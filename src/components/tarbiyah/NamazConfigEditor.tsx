import React from "react";
import { BookOpen, Plus, Sparkles, Trash2 } from "lucide-react";
import {
  TARBIYAH_NAMAZ_WAQTS,
  TarbiyahMcqOption,
  TarbiyahNamazConfig,
  TarbiyahNamazExtraItem,
  TarbiyahNamazMode,
  TarbiyahNamazRawatibStyle,
  TarbiyahNamazWaqtId,
  computeTarbiyahNamazBreakdown,
} from "../../types";

export const ALL_NAMAZ_WAQT_IDS: TarbiyahNamazWaqtId[] = [
  "subh",
  "dhuhr",
  "asr",
  "maghrib",
  "isha",
];

export function createDefaultNamazConfig(
  mode: TarbiyahNamazMode = "five_waqt_rawatib"
): TarbiyahNamazConfig {
  return {
    mode,
    simplePoints: { yes: 10, no: 0 },
    fardPoints: { jamaath: 2, adaa: 1.5, qaza: 1, missed: 0 },
    rawatibStyle: "simple_binary",
    rawatibPoints: 1,
    simpleRawatibWaqts: {
      subh: true,
      dhuhr: true,
      asr: true,
      maghrib: true,
      isha: true,
    },
    rawatibWaqtConfig: {
      subh: true,
      dhuhrBefore: true,
      dhuhrAfter: true,
      asr: false,
      maghrib: true,
      isha: true,
    },
    extraWaqtItems: [],
  };
}

export function normalizeNamazConfigForForm(
  cfg?: TarbiyahNamazConfig | null,
  fallbackMode: TarbiyahNamazMode = "five_waqt_rawatib",
  fallbackOptions?: TarbiyahMcqOption[] | null
): TarbiyahNamazConfig {
  const def = createDefaultNamazConfig(cfg?.mode || fallbackMode);
  const optYes = fallbackOptions?.find((o) => o.label === "yes" || o.labelMl?.includes("നിസ്കരിച്ചു"));
  const optNo = fallbackOptions?.find((o) => o.label === "no" || o.labelMl?.trim() === "ഇല്ല");

  if (!cfg) {
    return {
      ...def,
      simplePoints: {
        yes: optYes != null ? Number(optYes.points) || 10 : 10,
        no: optNo != null ? Number(optNo.points) || 0 : 0,
      },
    };
  }

  const inferredStyle: TarbiyahNamazRawatibStyle =
    cfg.rawatibStyle === "simple_binary" || cfg.rawatibStyle === "detailed_before_after"
      ? cfg.rawatibStyle
      : cfg.mode === "five_waqt_rawatib"
        ? "detailed_before_after"
        : "simple_binary";

  return {
    ...def,
    ...cfg,
    mode: cfg.mode || fallbackMode,
    simplePoints: {
      yes:
        cfg.simplePoints?.yes !== undefined
          ? Number(cfg.simplePoints.yes)
          : optYes != null
            ? Number(optYes.points) || 10
            : 10,
      no:
        cfg.simplePoints?.no !== undefined
          ? Number(cfg.simplePoints.no)
          : optNo != null
            ? Number(optNo.points) || 0
            : 0,
    },
    fardPoints: {
      jamaath: cfg.fardPoints?.jamaath ?? 2,
      adaa: cfg.fardPoints?.adaa ?? 1.5,
      qaza: cfg.fardPoints?.qaza ?? 1,
      missed: cfg.fardPoints?.missed ?? 0,
    },
    rawatibStyle: inferredStyle,
    rawatibPoints: cfg.rawatibPoints ?? 1,
    simpleRawatibWaqts: {
      subh: cfg.simpleRawatibWaqts?.subh !== false,
      dhuhr: cfg.simpleRawatibWaqts?.dhuhr !== false,
      asr: cfg.simpleRawatibWaqts?.asr !== false,
      maghrib: cfg.simpleRawatibWaqts?.maghrib !== false,
      isha: cfg.simpleRawatibWaqts?.isha !== false,
    },
    rawatibWaqtConfig: {
      subh: cfg.rawatibWaqtConfig?.subh !== false,
      dhuhrBefore: cfg.rawatibWaqtConfig?.dhuhrBefore !== false,
      dhuhrAfter: cfg.rawatibWaqtConfig?.dhuhrAfter !== false,
      asr: cfg.rawatibWaqtConfig?.asr === true,
      maghrib: cfg.rawatibWaqtConfig?.maghrib !== false,
      isha: cfg.rawatibWaqtConfig?.isha !== false,
    },
    extraWaqtItems: Array.isArray(cfg.extraWaqtItems)
      ? cfg.extraWaqtItems.map((it, idx) => ({
          id: it?.id || `extra_${idx + 1}`,
          labelMl: it?.labelMl || "",
          points: Number(it?.points) > 0 ? Number(it.points) : 1,
          waqts: Array.isArray(it?.waqts) ? [...it.waqts] : [...ALL_NAMAZ_WAQT_IDS],
        }))
      : [],
  };
}

export function formatNamazConfigSummaryMl(cfg?: TarbiyahNamazConfig | null): string {
  if (!cfg) return "5 വക്ത് ഫർദ്";
  const parts: string[] = [];
  if (cfg.mode === "simple") {
    parts.push("സിമ്പിൾ (നിസ്കരിച്ചു / ഇല്ല)");
  } else if (cfg.mode === "five_waqt") {
    parts.push("5 വക്ത് ഫർദ് മാത്രം");
  } else {
    const isSimpleRw = cfg.rawatibStyle === "simple_binary";
    parts.push(isSimpleRw ? "5 വക്ത് + ലളിത സുന്നത്ത്" : "5 വക്ത് + റവാത്തിബ് (മുമ്പ്/ശേഷം)");
  }
  const extras = (cfg.extraWaqtItems || []).filter(
    (it) => it && it.labelMl?.trim() && (it.waqts?.length || 0) > 0
  );
  if (cfg.mode === "five_waqt_rawatib" && extras.length > 0) {
    parts.push(extras.map((e) => e.labelMl.trim()).join(", "));
  }
  return parts.join(" · ");
}

interface NamazConfigEditorProps {
  value: TarbiyahNamazConfig;
  onChange: (next: TarbiyahNamazConfig) => void;
  options?: TarbiyahMcqOption[];
  themeDark?: boolean;
  onOpenGuide?: () => void;
}

const RAWATIB_SLOT_OPTIONS = [
  { id: "subh", label: "സുബ്ഹ്" },
  { id: "dhuhrBefore", label: "ളുഹർ മുമ്പ്" },
  { id: "dhuhrAfter", label: "ളുഹർ ശേഷം" },
  { id: "asr", label: "അസർ" },
  { id: "maghrib", label: "മഗ്രിബ്" },
  { id: "isha", label: "ഇശാ" },
] as const;

/** Allows clearing and retyping numbers/decimals smoothly on mobile keyboards without snapping mid-keystroke. */
const SafeDecimalInput: React.FC<{
  value: number;
  min: number;
  max: number;
  fallback: number;
  onCommit: (next: number) => void;
  className?: string;
  ariaLabel?: string;
}> = ({ value, min, max, fallback, onCommit, className = "", ariaLabel }) => {
  const [draft, setDraft] = React.useState(String(value));
  const focusedRef = React.useRef(false);

  React.useEffect(() => {
    if (!focusedRef.current) setDraft(String(value));
  }, [value]);

  return (
    <input
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step="any"
      aria-label={ariaLabel}
      value={draft}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw.trim() !== "") {
          const parsed = Number(raw);
          if (Number.isFinite(parsed)) {
            onCommit(Math.min(max, Math.max(min, parsed)));
          }
        }
      }}
      onBlur={() => {
        focusedRef.current = false;
        const parsed = draft.trim() !== "" ? Number(draft) : NaN;
        const safe = Number.isFinite(parsed)
          ? Math.min(max, Math.max(min, parsed))
          : fallback;
        setDraft(String(safe));
        onCommit(safe);
      }}
      className={className}
    />
  );
};

export const NamazConfigEditor: React.FC<NamazConfigEditorProps> = ({
  value,
  onChange,
  options,
  themeDark = false,
  onOpenGuide,
}) => {
  const cfg = normalizeNamazConfigForForm(value, value?.mode || "five_waqt_rawatib", options);
  const simplePts = cfg.simplePoints!;
  const fardPts = cfg.fardPoints!;
  const rwStyle = cfg.rawatibStyle || "simple_binary";
  const simpleRwWaqts = cfg.simpleRawatibWaqts!;
  const rwCfg = cfg.rawatibWaqtConfig!;
  const extraItems = cfg.extraWaqtItems || [];
  const breakdown = computeTarbiyahNamazBreakdown(cfg, options);

  const inputCls = themeDark
    ? "bg-slate-950 border-slate-800 text-white"
    : "bg-white border-slate-200 text-slate-900";

  const addExtraItem = (presetLabel = "") => {
    const nextItem: TarbiyahNamazExtraItem = {
      id: `nx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      labelMl: presetLabel,
      points: 1,
      waqts: [...ALL_NAMAZ_WAQT_IDS],
    };
    onChange({
      ...cfg,
      extraWaqtItems: [...extraItems, nextItem],
    });
  };

  const updateExtraItem = (
    itemId: string,
    patch: Partial<TarbiyahNamazExtraItem>
  ) => {
    onChange({
      ...cfg,
      extraWaqtItems: extraItems.map((it) =>
        it.id === itemId ? { ...it, ...patch } : it
      ),
    });
  };

  const toggleExtraWaqt = (itemId: string, waqtId: TarbiyahNamazWaqtId) => {
    const item = extraItems.find((it) => it.id === itemId);
    if (!item) return;
    const has = item.waqts.includes(waqtId);
    const nextWaqts = has
      ? item.waqts.filter((w) => w !== waqtId)
      : [...item.waqts, waqtId];
    updateExtraItem(itemId, { waqts: nextWaqts });
  };

  const removeExtraItem = (itemId: string) => {
    onChange({
      ...cfg,
      extraWaqtItems: extraItems.filter((it) => it.id !== itemId),
    });
  };

  return (
    <div className="p-3.5 sm:p-4 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl space-y-3.5">
      {/* Header & Live Max Points Preview */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="space-y-0.5 min-w-0">
          <h5 className="font-black text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
            നിസ്കാര ട്രാക്കിംഗ് & ഇനങ്ങൾ ക്രമീകരണം
          </h5>
          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
            ആകെ പരമാവധി പോയിന്റ്: <span className="font-black">{breakdown.total} pt</span>
          </p>
        </div>

        {onOpenGuide && (
          <button
            type="button"
            onClick={onOpenGuide}
            className="w-full sm:w-auto min-h-[44px] px-3.5 bg-emerald-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:bg-emerald-500 shadow-xs whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>സദർ ഗൈഡ് & പ്രിവ്യൂ</span>
          </button>
        )}
      </div>

      {/* Mode Selection */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {[
          { id: "simple", label: "1. സിമ്പിൾ (Yes/No)" },
          { id: "five_waqt", label: "2. 5 വക്ത് ഫർദ് മാത്രം" },
          { id: "five_waqt_rawatib", label: "3. 5 വക്ത് + റവാത്തിബ് സുന്നത്തുകൾ" },
        ].map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onChange({ ...cfg, mode: m.id as TarbiyahNamazMode })}
            className={`min-h-[44px] p-3 rounded-xl border text-left font-bold text-xs transition cursor-pointer ${
              cfg.mode === m.id
                ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                : themeDark
                ? "bg-slate-900 text-slate-300 border-slate-800 hover:border-emerald-500"
                : "bg-white text-slate-700 border-slate-200 hover:border-emerald-400"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* MODE 1: Simple (നിസ്കരിച്ചു / ഇല്ല only) */}
      {cfg.mode === "simple" && (
        <div className="p-3 rounded-xl border border-emerald-200/80 dark:border-emerald-800/50 bg-white/70 dark:bg-slate-900/60 space-y-2.5 text-xs">
          <div className="font-bold text-emerald-900 dark:text-emerald-200 leading-snug">
            രക്ഷിതാവിന് &quot;നിസ്കരിച്ചു&quot; അല്ലെങ്കിൽ &quot;ഇല്ല&quot; എന്നീ 2 ഓപ്ഷനുകൾ മാത്രം ലഭിക്കും:
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                നിസ്കരിച്ചു (പോയിന്റ്)
              </label>
              <SafeDecimalInput
                min={0}
                max={200}
                fallback={10}
                value={simplePts.yes}
                ariaLabel="നിസ്കരിച്ചു പോയിന്റ്"
                onCommit={(v) =>
                  onChange({ ...cfg, simplePoints: { ...simplePts, yes: v } })
                }
                className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-xs font-mono font-bold tabular-nums ${inputCls}`}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                ഇല്ല (പോയിന്റ്)
              </label>
              <SafeDecimalInput
                min={0}
                max={200}
                fallback={0}
                value={simplePts.no}
                ariaLabel="ഇല്ല പോയിന്റ്"
                onCommit={(v) =>
                  onChange({ ...cfg, simplePoints: { ...simplePts, no: v } })
                }
                className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-xs font-mono font-bold tabular-nums ${inputCls}`}
              />
            </div>
          </div>
        </div>
      )}

      {/* MODE 2 & 3: Fard Points */}
      {cfg.mode !== "simple" && (
        <div className="space-y-3.5 pt-2 border-t border-emerald-200 dark:border-emerald-800/60 text-xs">
          {/* Fard Prayer Points */}
          <div className="space-y-1.5">
            <span className="font-bold text-emerald-900 dark:text-emerald-200 block tabular-nums">
              ഓരോ ഫർദ് നിസ്കാരത്തിന്റെയും പോയിന്റുകൾ (5 വക്ത് = {breakdown.fardTotal} pt):
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { key: "jamaath" as const, label: "ജമാഅത്ത്", fb: 2 },
                { key: "adaa" as const, label: "അദാഅ്", fb: 1.5 },
                { key: "qaza" as const, label: "ഖളാഅ്", fb: 1 },
                { key: "missed" as const, label: "ഇല്ല", fb: 0 },
              ].map((st) => (
                <div key={st.key} className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {st.label}
                  </label>
                  <SafeDecimalInput
                    min={0}
                    max={50}
                    fallback={st.fb}
                    value={fardPts[st.key]}
                    ariaLabel={`${st.label} പോയിന്റ്`}
                    onCommit={(val) =>
                      onChange({
                        ...cfg,
                        fardPoints: { ...fardPts, [st.key]: val },
                      })
                    }
                    className={`w-full min-h-[44px] px-2.5 rounded-xl border text-base sm:text-xs font-mono font-bold tabular-nums ${inputCls}`}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* MODE 3 ONLY: Rawatib Settings + Custom Extra Items */}
          {cfg.mode === "five_waqt_rawatib" && (
            <>
              <div className="p-3 rounded-xl border border-emerald-200/80 dark:border-emerald-800/50 bg-white/70 dark:bg-slate-900/60 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="font-bold text-emerald-900 dark:text-emerald-200 tabular-nums">
                    സുന്നത്ത് നിസ്കാരം ({breakdown.rawatibCount} എണ്ണം = {breakdown.rawatibTotal} pt)
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      ഓരോന്നിനും പോയിന്റ്:
                    </label>
                    <SafeDecimalInput
                      min={0.5}
                      max={10}
                      fallback={1}
                      value={cfg.rawatibPoints ?? 1}
                      ariaLabel="ഓരോ സുന്നത്തിനും പോയിന്റ്"
                      onCommit={(val) =>
                        onChange({ ...cfg, rawatibPoints: val })
                      }
                      className={`w-20 min-h-[44px] px-2.5 rounded-xl border text-base sm:text-xs font-mono font-bold text-center tabular-nums ${inputCls}`}
                    />
                  </div>
                </div>

                {/* Style selector: Simple (Default) vs Detailed Before/After */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                    സുന്നത്ത് രേഖപ്പെടുത്തുന്ന രീതി:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onChange({ ...cfg, rawatibStyle: "simple_binary" })
                      }
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-left font-bold text-xs cursor-pointer transition ${
                        rwStyle === "simple_binary"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : themeDark
                          ? "bg-slate-950 text-slate-300 border-slate-800"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      ലളിതമായ രീതി (നിസ്കരിച്ചു / ഇല്ല)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({ ...cfg, rawatibStyle: "detailed_before_after" })
                      }
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-left font-bold text-xs cursor-pointer transition ${
                        rwStyle === "detailed_before_after"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : themeDark
                          ? "bg-slate-950 text-slate-300 border-slate-800"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      വിശദമായ രീതി (മുമ്പ് / ശേഷം വെവ്വേറെ)
                    </button>
                  </div>
                </div>

                {rwStyle === "simple_binary" ? (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                      ഏതെല്ലാം വക്ത്തുകളിൽ &quot;സുന്നത്ത്: നിസ്കരിച്ചു / ഇല്ല&quot; കാണിക്കണം:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {TARBIYAH_NAMAZ_WAQTS.map((w) => {
                        const checked = simpleRwWaqts[w.id] !== false;
                        return (
                          <label
                            key={w.id}
                            className={`flex items-center gap-2 cursor-pointer font-bold min-h-[44px] px-3 rounded-xl border transition ${
                              checked
                                ? "bg-emerald-600/10 border-emerald-500/60 text-emerald-900 dark:text-emerald-200"
                                : themeDark
                                  ? "border-slate-800 text-slate-400"
                                  : "border-slate-200 text-slate-600"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                onChange({
                                  ...cfg,
                                  simpleRawatibWaqts: {
                                    ...simpleRwWaqts,
                                    [w.id]: e.target.checked,
                                  },
                                });
                              }}
                              className="w-4 h-4 accent-emerald-600 shrink-0"
                            />
                            <span className="whitespace-nowrap">{w.labelMl}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                      ഏതെല്ലാം വക്ത്തുകൾക്ക് റവാത്തിബ് (മുമ്പ്/ശേഷം) വേണം:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {RAWATIB_SLOT_OPTIONS.map((w) => {
                        const checked =
                          w.id === "asr" ? rwCfg.asr === true : rwCfg[w.id] !== false;
                        return (
                          <label
                            key={w.id}
                            className={`flex items-center gap-2 cursor-pointer font-bold min-h-[44px] px-3 rounded-xl border transition ${
                              checked
                                ? "bg-emerald-600/10 border-emerald-500/60 text-emerald-900 dark:text-emerald-200"
                                : themeDark
                                  ? "border-slate-800 text-slate-400"
                                  : "border-slate-200 text-slate-600"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                onChange({
                                  ...cfg,
                                  rawatibWaqtConfig: {
                                    ...rwCfg,
                                    [w.id]: e.target.checked,
                                  },
                                });
                              }}
                              className="w-4 h-4 accent-emerald-600 shrink-0"
                            />
                            <span className="whitespace-nowrap">{w.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Custom Extra Items per Waqt (Dhikr & Dua, etc.) - Mode 3 only */}
              <div className="p-3 rounded-xl border border-emerald-200/80 dark:border-emerald-800/50 bg-white/70 dark:bg-slate-900/60 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                    <span className="font-bold text-emerald-900 dark:text-emerald-200">
                      അധിക ഇനങ്ങൾ (ദിക്ർ & ദുആ)
                    </span>
                    {breakdown.extraTotal > 0 && (
                      <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        +{breakdown.extraTotal} pt
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => addExtraItem("ദിക്ർ & ദുആ")}
                      className="min-h-[44px] px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-800 dark:text-amber-300 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>ദിക്ർ & ദുആ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addExtraItem("")}
                      className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>പുതിയ ഇനം</span>
                    </button>
                  </div>
                </div>

                {extraItems.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    നിസ്കാരത്തോടൊപ്പം ദിക്ർ & ദുആയോ മറ്റ് പ്രത്യേക പ്രവർത്തനങ്ങളോ കൂടി പോയിന്റായി നൽകണമെങ്കിൽ മുകളിലെ ബട്ടൺ വഴി ചേർക്കാം.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {extraItems.map((item, idx) => {
                      const allSelected = ALL_NAMAZ_WAQT_IDS.every((w) =>
                        item.waqts.includes(w)
                      );
                      const itemTotal = Number(
                        ((Number(item.points) || 0) * item.waqts.length).toFixed(2)
                      );
                      return (
                        <div
                          key={item.id || idx}
                          className={`p-3 rounded-xl border space-y-2.5 ${
                            themeDark
                              ? "bg-slate-950/70 border-slate-800"
                              : "bg-slate-50 border-slate-200"
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                            <div className="flex-1 min-w-0 space-y-1">
                              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                ഇനത്തിന്റെ പേര്
                              </label>
                              <input
                                type="text"
                                value={item.labelMl}
                                onChange={(e) =>
                                  updateExtraItem(item.id, { labelMl: e.target.value })
                                }
                                placeholder="ഉദാ: ദിക്ർ & ദുആ / ആയത്തുൽ കുർസി"
                                className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-xs font-bold ${inputCls}`}
                              />
                            </div>
                            <div className="flex items-end gap-2 shrink-0">
                              <div className="flex-1 sm:flex-initial space-y-1">
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                  പോയിന്റ്
                                </label>
                                <SafeDecimalInput
                                  min={0.5}
                                  max={50}
                                  fallback={1}
                                  value={item.points}
                                  ariaLabel="അധിക ഇനത്തിന്റെ പോയിന്റ്"
                                  onCommit={(v) =>
                                    updateExtraItem(item.id, { points: v })
                                  }
                                  className={`w-full sm:w-20 min-h-[44px] px-2 rounded-xl border text-base sm:text-xs font-mono font-bold text-center tabular-nums ${inputCls}`}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => removeExtraItem(item.id)}
                                title="നീക്കം ചെയ്യുക"
                                aria-label="അധിക ഇനം നീക്കം ചെയ്യുക"
                                className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-rose-500 flex items-center justify-center cursor-pointer hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  updateExtraItem(item.id, {
                                    waqts: allSelected ? [] : [...ALL_NAMAZ_WAQT_IDS],
                                  })
                                }
                                className={`min-h-[44px] sm:min-h-[36px] px-3 rounded-lg border text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                                  allSelected
                                    ? "bg-emerald-600 text-white border-emerald-600"
                                    : themeDark
                                    ? "bg-slate-900 text-slate-300 border-slate-700"
                                    : "bg-white text-slate-700 border-slate-200"
                                }`}
                              >
                                എല്ലാ വക്തും
                              </button>
                              {TARBIYAH_NAMAZ_WAQTS.map((w) => {
                                const active = item.waqts.includes(w.id);
                                return (
                                  <button
                                    key={w.id}
                                    type="button"
                                    onClick={() => toggleExtraWaqt(item.id, w.id)}
                                    className={`min-h-[44px] sm:min-h-[36px] px-3 rounded-lg border text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                                      active
                                        ? "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200 border-emerald-500"
                                        : themeDark
                                        ? "bg-slate-900 text-slate-400 border-slate-800"
                                        : "bg-white text-slate-500 border-slate-200"
                                    }`}
                                  >
                                    {active ? "✓ " : ""}
                                    {w.labelMl}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                              {item.waqts.length} വക്ത് · +{itemTotal} pt
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Live Breakdown Footer */}
          <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
            <span>കണക്ക്:</span>
            <span>ഫർദ് ({breakdown.fardTotal} pt)</span>
            {cfg.mode === "five_waqt_rawatib" && (
              <span>+ സുന്നത്ത് ({breakdown.rawatibTotal} pt)</span>
            )}
            {cfg.mode === "five_waqt_rawatib" && breakdown.extraTotal > 0 && (
              <span>+ അധിക ഇനങ്ങൾ ({breakdown.extraTotal} pt)</span>
            )}
            <span className="font-black">= ആകെ {breakdown.total} pt</span>
          </div>
        </div>
      )}
    </div>
  );
};

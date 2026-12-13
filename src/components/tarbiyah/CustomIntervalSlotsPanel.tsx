import React from "react";
import { AlertTriangle, RotateCcw, Trash2, Wrench } from "lucide-react";
import {
  TarbiyahCadenceBucketKey,
  TarbiyahCadenceSchedule,
  TarbiyahCycle,
} from "../../types";
import {
  ALL_TARBIYAH_CADENCE_BUCKETS,
  enumerateBucketIntervalSlots,
  getBucketDefaultPrefixMl,
  getCadenceLabelMl,
  getQuestionCadenceBucket,
  isCustomIntervalBucket,
} from "../../utils/tarbiyahCadence";
import { TarbiyahValidationError } from "../../utils/tarbiyahValidation";

interface SlotPrefixBarProps {
  labelMl: string;
  currentPrefix?: string;
  defaultPrefix: string;
  presets?: string[];
  onChangePrefix: (nextPrefix: string) => void;
  surfaceCls: string;
  inputCls: string;
}

export function SlotPrefixBar({
  labelMl,
  currentPrefix = "",
  defaultPrefix,
  presets = ["Task", "ഘട്ടം", "Unit"],
  onChangePrefix,
  surfaceCls,
  inputCls,
}: SlotPrefixBarProps) {
  const uniquePresets = Array.from(new Set([defaultPrefix, ...presets])).filter(Boolean);
  const effective = currentPrefix.trim() || defaultPrefix;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-y border-slate-200/70 dark:border-slate-800">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mr-1">
          {labelMl}:
        </span>
        {uniquePresets.map((p) => {
          const isSelected = effective === p;
          return (
            <button
              key={p}
              type="button"
              onClick={() => onChangePrefix(p === defaultPrefix ? "" : p)}
              className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer transition whitespace-nowrap ${
                isSelected
                  ? "bg-emerald-600 text-white border-emerald-500"
                  : surfaceCls
              }`}
            >
              {p} 1, 2...
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
          കസ്റ്റം പേര്:
        </span>
        <input
          type="text"
          value={currentPrefix}
          onChange={(e) => onChangePrefix(e.target.value.slice(0, 24))}
          placeholder={defaultPrefix}
          aria-label={labelMl}
          className={`w-28 min-h-[32px] px-2.5 rounded-lg border text-xs font-bold outline-none ${inputCls}`}
        />
      </div>
    </div>
  );
}

interface CustomIntervalSlotsPanelProps {
  cycle: Partial<TarbiyahCycle>;
  onPatchBucketSched: (
    bucket: TarbiyahCadenceBucketKey,
    patch: Partial<TarbiyahCadenceSchedule>
  ) => void;
  focusedFieldId?: string | null;
  validationErrors?: TarbiyahValidationError[];
  themeDark?: boolean;
}

export default function CustomIntervalSlotsPanel({
  cycle,
  onPatchBucketSched,
  focusedFieldId = null,
  validationErrors = [],
  themeDark = false,
}: CustomIntervalSlotsPanelProps) {
  const activeBuckets = React.useMemo(() => {
    const activeQs = (cycle.questions || []).filter((q) => q && q.enabled !== false);
    const present = new Set<TarbiyahCadenceBucketKey>();
    activeQs.forEach((q) => {
      const b = getQuestionCadenceBucket(q);
      if (isCustomIntervalBucket(b)) present.add(b);
    });
    return ALL_TARBIYAH_CADENCE_BUCKETS.filter((b) => present.has(b));
  }, [cycle.questions]);

  if (activeBuckets.length === 0) return null;

  const surfaceCls = themeDark
    ? "bg-slate-900 border-slate-800 text-white"
    : "bg-white border-slate-200 text-slate-900";
  const inputCls = themeDark
    ? "bg-slate-950 border-slate-800 text-white"
    : "bg-slate-50 border-slate-200 text-slate-900";

  const focusCls = (id: string) =>
    focusedFieldId === id ? "ring-2 ring-rose-500 border-rose-500" : "";

  const renderErrs = (targetId: string) => {
    const matched = validationErrors.filter((e) => e.targetId === targetId);
    if (matched.length === 0) return null;
    return (
      <div className="space-y-1.5 pt-1">
        {matched.map((err, i) => (
          <div
            key={`${targetId}_${i}`}
            className="p-2.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/40 text-xs space-y-1"
          >
            <div className="flex items-start gap-1.5 font-bold text-rose-800 dark:text-rose-300">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{err.messageMl}</span>
            </div>
            <div className="flex items-start gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 pl-5">
              <Wrench className="w-3 h-3 shrink-0 mt-0.5 text-emerald-600" />
              <span>{err.resolutionMl}</span>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {activeBuckets.map((bucket) => {
        const sched = cycle.cadenceSchedules?.[bucket] || {};
        const slots = enumerateBucketIntervalSlots(cycle, bucket);
        const skipped = sched.skippedSlots || [];
        const activeSlots = slots.filter((s) => !skipped.includes(s.slotKey));
        const removedSlots = slots.filter((s) => skipped.includes(s.slotKey));
        const bucketTargetId = `tarbiyah-field-customBucket-${bucket}`;
        const defaultPrefix = getBucketDefaultPrefixMl(bucket);

        return (
          <div
            key={bucket}
            id={bucketTargetId}
            className={`p-3.5 rounded-2xl border space-y-3 transition ${inputCls} ${focusCls(bucketTargetId)}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs sm:text-sm font-black">
                  {getCadenceLabelMl(bucket)} · സ്ലോട്ട് കാർഡുകൾ ({activeSlots.length}/{slots.length})
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  ആരംഭ തീയതി മുതൽ സ്വയം തയ്യാറാക്കിയ സ്ലോട്ടുകൾ · പേരും തീയതിയും നേരിട്ട് തിരുത്താം
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={sched.enabled !== false}
                  onChange={(e) => onPatchBucketSched(bucket, { enabled: e.target.checked })}
                  className="w-4 h-4 accent-emerald-600"
                />
                <span>സജീവം</span>
              </label>
            </div>

            <SlotPrefixBar
              labelMl="സ്ലോട്ട് പേര് പ്രിഫിക്സ്"
              currentPrefix={sched.slotPrefixMl || ""}
              defaultPrefix={defaultPrefix}
              presets={bucket === "monthly" ? ["മാസം", "Task", "ഘട്ടം"] : ["Task", "ഘട്ടം", "Unit"]}
              onChangePrefix={(val) => onPatchBucketSched(bucket, { slotPrefixMl: val })}
              surfaceCls={surfaceCls}
              inputCls={surfaceCls}
            />

            {renderErrs(bucketTargetId)}

            {activeSlots.length === 0 ? (
              <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                എല്ലാ സ്ലോട്ടുകളും ഒഴിവാക്കിയിരിക്കുന്നു. താഴെ നിന്ന് ആവശ്യമുള്ള സ്ലോട്ടുകൾ തിരിച്ചെടുക്കാം.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {activeSlots.map((slot) => {
                  const cardId = `tarbiyah-field-customSlot-${bucket}-${slot.slotKey}`;
                  const ov = sched.slotOverrides?.[slot.slotKey] || {};
                  const hasCustom = slot.isCustomDates || slot.isCustomLabel;

                  const patchSlotOv = (patch: {
                    startYmd?: string;
                    endYmd?: string;
                    startTime?: string;
                    endTime?: string;
                  }) => {
                    const curOvs = { ...(sched.slotOverrides || {}) };
                    const curSlotOv = curOvs[slot.slotKey] || {};
                    const nextSlotOv = { ...curSlotOv, ...patch };
                    curOvs[slot.slotKey] = nextSlotOv;
                    onPatchBucketSched(bucket, { slotOverrides: curOvs });
                  };

                  const patchSlotLabel = (nextVal: string) => {
                    const curLabels = { ...(sched.slotLabels || {}) };
                    if (!nextVal.trim()) {
                      delete curLabels[slot.slotKey];
                    } else {
                      curLabels[slot.slotKey] = nextVal;
                    }
                    onPatchBucketSched(bucket, { slotLabels: curLabels });
                  };

                  const resetSlot = () => {
                    const curOvs = { ...(sched.slotOverrides || {}) };
                    delete curOvs[slot.slotKey];
                    const curLabels = { ...(sched.slotLabels || {}) };
                    delete curLabels[slot.slotKey];
                    onPatchBucketSched(bucket, {
                      slotOverrides: curOvs,
                      slotLabels: curLabels,
                    });
                  };

                  return (
                    <div
                      key={slot.slotKey}
                      id={cardId}
                      className={`p-3 rounded-2xl border space-y-2.5 transition ${focusCls(cardId)} ${
                        hasCustom
                          ? themeDark
                            ? "bg-slate-900 border-amber-700/70"
                            : "bg-white border-amber-300"
                          : surfaceCls
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                          <input
                            type="text"
                            value={sched.slotLabels?.[slot.slotKey] ?? slot.labelMl}
                            onChange={(e) => patchSlotLabel(e.target.value)}
                            aria-label={`${slot.labelMl} പേര്`}
                            className={`w-36 sm:w-44 min-h-[36px] px-2.5 rounded-xl border text-xs font-black ${inputCls}`}
                          />
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                            {slot.rangeLabel}
                          </span>
                          {hasCustom && (
                            <span className="text-[11px] font-extrabold text-amber-600 dark:text-amber-400">
                              · തിരുത്തിയത്
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {hasCustom && (
                            <button
                              type="button"
                              onClick={resetSlot}
                              className="min-h-[36px] px-2.5 rounded-xl border border-amber-300 dark:border-amber-800 text-[11px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>ഡിഫോൾട്ടാക്കുക</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onPatchBucketSched(bucket, {
                                skippedSlots: [...skipped, slot.slotKey],
                              })
                            }
                            aria-label={`${slot.labelMl} ഒഴിവാക്കുക`}
                            className="min-h-[36px] min-w-[36px] rounded-xl border border-slate-200 dark:border-slate-700 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold mb-1">തുടങ്ങുന്ന തീയതി</label>
                          <input
                            type="date"
                            value={ov.startYmd || slot.startYmd}
                            onChange={(e) => {
                              const v = e.target.value;
                              const curEnd = ov.endYmd || slot.endYmd;
                              patchSlotOv({
                                startYmd: v,
                                endYmd: curEnd >= v ? curEnd : v,
                              });
                            }}
                            className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${inputCls}`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold mb-1">അവസാന തീയതി</label>
                          <input
                            type="date"
                            value={ov.endYmd || slot.endYmd}
                            onChange={(e) => {
                              const v = e.target.value;
                              const curStart = ov.startYmd || slot.startYmd;
                              patchSlotOv({
                                startYmd: curStart <= v ? curStart : v,
                                endYmd: v,
                              });
                            }}
                            className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${inputCls}`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold mb-1">സമയം മുതൽ</label>
                          <input
                            type="time"
                            value={ov.startTime ?? slot.startTime ?? ""}
                            onChange={(e) => patchSlotOv({ startTime: e.target.value })}
                            className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${inputCls}`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold mb-1">സമയം വരെ</label>
                          <input
                            type="time"
                            value={ov.endTime ?? slot.endTime ?? ""}
                            onChange={(e) => patchSlotOv({ endTime: e.target.value })}
                            className={`w-full min-h-[38px] px-2 rounded-xl border text-xs font-mono tabular-nums ${inputCls}`}
                          />
                        </div>
                      </div>

                      {renderErrs(cardId)}
                    </div>
                  );
                })}
              </div>
            )}

            {removedSlots.length > 0 && (
              <div className="pt-1 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                  ഒഴിവാക്കിയ സ്ലോട്ടുകൾ ({removedSlots.length}) · ടാപ്പ് ചെയ്ത് തിരിച്ചെടുക്കാം:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {removedSlots.map((s) => (
                    <button
                      key={s.slotKey}
                      type="button"
                      onClick={() =>
                        onPatchBucketSched(bucket, {
                          skippedSlots: skipped.filter((k) => k !== s.slotKey),
                        })
                      }
                      className="min-h-[34px] px-2.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5 cursor-pointer tabular-nums"
                    >
                      <RotateCcw className="w-3 h-3 shrink-0" />
                      <span>{s.labelMl} ({s.rangeLabel}) · തിരിച്ചെടുക്കുക</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

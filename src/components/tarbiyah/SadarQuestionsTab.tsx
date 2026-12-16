import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Pin,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  TarbiyahAnswerType,
  TarbiyahCadenceBucketKey,
  TarbiyahCycle,
  TarbiyahMcqOption,
  TarbiyahNamazConfig,
  TarbiyahQuestion,
  TarbiyahQuestionTarget,
  computeTarbiyahQuestionMaxPoints,
} from "../../types";
import {
  DEFAULT_TARBIYAH_QUESTIONS,
  cloneTarbiyahQuestions,
  createQuestionDefaultsForType,
} from "../../utils/tarbiyahEngine";
import {
  ALL_TARBIYAH_CADENCE_BUCKETS,
  bucketToQuestionCadenceFields,
  formatQuestionDailySummaryMl,
  getCadenceLabelMl,
  getCadenceShortMl,
  getQuestionCadenceBucket,
  getRoleDailyDefaultWindow,
  isCustomIntervalBucket,
  sortQuestionsPinnedFirst,
} from "../../utils/tarbiyahCadence";
import { TarbiyahSadarNamazGuideModal } from "./TarbiyahSadarNamazGuideModal";
import {
  NamazConfigEditor,
  createDefaultNamazConfig,
  formatNamazConfigSummaryMl,
  normalizeNamazConfigForForm,
} from "./NamazConfigEditor";
import {
  QuestionSpecialFormState,
  QuestionSpecialWindowEditor,
  createEmptyQuestionSpecialFormState,
  questionToSpecialFormState,
  validateAndBuildQuestionSpecialPayloads,
} from "./QuestionSpecialWindowEditor";

interface SadarQuestionsTabProps {
  cycle: TarbiyahCycle;
  onUpdateCycle: (updater: (prev: TarbiyahCycle) => TarbiyahCycle) => void;
  focusedFieldId?: string | null;
  themeDark?: boolean;
}

export default function SadarQuestionsTab({
  cycle,
  onUpdateCycle,
  focusedFieldId = null,
  themeDark = false,
}: SadarQuestionsTabProps) {
  const [targetFilter, setTargetFilter] = useState<"all" | "parent" | "teacher">("all");
  const [showAddForm, setShowAddForm] = useState(false);

  // Add / Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleMl, setTitleMl] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [descriptionMl, setDescriptionMl] = useState("");
  const [target, setTarget] = useState<TarbiyahQuestionTarget>("parent");
  const [cadenceBucket, setCadenceBucket] = useState<TarbiyahCadenceBucketKey>("term");
  const [answerType, setAnswerType] = useState<TarbiyahAnswerType>("stars");
  const [maxPoints, setMaxPoints] = useState(5);
  const [starCount, setStarCount] = useState(5);
  const [stepSize, setStepSize] = useState(1);
  const [presetsCsv, setPresetsCsv] = useState("0, 5, 10, 15, 20");
  const [options, setOptions] = useState<TarbiyahMcqOption[]>([]);
  const [namazConfig, setNamazConfig] = useState<TarbiyahNamazConfig>(() =>
    createDefaultNamazConfig("five_waqt_rawatib")
  );
  const [showGuideModal, setShowGuideModal] = useState(false);
  const defaultDailyHint = useMemo(() => {
    const pw = getRoleDailyDefaultWindow(cycle, "parent");
    const tw = getRoleDailyDefaultWindow(cycle, "teacher");
    return {
      parentStart: pw.startTime || "",
      parentEnd: pw.endTime || "",
      teacherStart: tw.startTime || "",
      teacherEnd: tw.endTime || "",
    };
  }, [cycle]);

  const [bonusEnabled, setBonusEnabled] = useState(false);
  const [bonusLabelMl, setBonusLabelMl] = useState("");
  const [bonusPoints, setBonusPoints] = useState(2);
  const [pinned, setPinned] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [specialForm, setSpecialForm] = useState<QuestionSpecialFormState>(() =>
    createEmptyQuestionSpecialFormState(defaultDailyHint)
  );
  const [specialFormError, setSpecialFormError] = useState<string | null>(null);

  const answerTypeLabel = (t: TarbiyahAnswerType): string => {
    if (t === "stars") return "നക്ഷത്രങ്ങൾ";
    if (t === "namaz_options") return "നിസ്കാരം";
    if (t === "mcq_points") return "ഓപ്ഷനുകൾ";
    if (t === "checklist_points") return "ടിക്ക് ചെക്ക്‌ലിസ്റ്റ്";
    if (t === "grade_pills") return "ഗ്രേഡ്";
    if (t === "yes_no") return "ഉണ്ട്/ഇല്ല";
    if (t === "slider") return "സ്ലൈഡർ";
    return "നമ്പർ";
  };

  const sortedQuestions = useMemo(
    () => sortQuestionsPinnedFirst(cycle.questions || []),
    [cycle.questions]
  );

  const filteredQuestions = useMemo(() => {
    if (targetFilter === "all") return sortedQuestions;
    return sortedQuestions.filter((q) => q.target === targetFilter || q.target === "both");
  }, [sortedQuestions, targetFilter]);

  const resetForm = () => {
    setEditingId(null);
    setTitleMl("");
    setTitleEn("");
    setDescriptionMl("");
    setTarget("parent");
    setCadenceBucket("term");
    setAnswerType("stars");
    setMaxPoints(5);
    setStarCount(5);
    setStepSize(1);
    setPresetsCsv("0, 5, 10, 15, 20");
    setOptions([]);
    setNamazConfig(createDefaultNamazConfig("five_waqt_rawatib"));
    setBonusEnabled(false);
    setBonusLabelMl("");
    setBonusPoints(2);
    setPinned(false);
    setShowAdvanced(false);
    setSpecialForm(createEmptyQuestionSpecialFormState(defaultDailyHint));
    setSpecialFormError(null);
    setShowAddForm(false);
  };

  const handleAnswerTypeSelect = (nextType: TarbiyahAnswerType) => {
    setAnswerType(nextType);
    const defs = createQuestionDefaultsForType(nextType);
    if (defs.cadence) {
      setCadenceBucket(getQuestionCadenceBucket({ cadence: defs.cadence, intervalDays: defs.intervalDays }));
    }
    if (defs.maxPoints !== undefined) setMaxPoints(defs.maxPoints);
    if (defs.starCount !== undefined) setStarCount(defs.starCount);
    if (defs.stepSize !== undefined) setStepSize(defs.stepSize);
    if (defs.quickPresets) setPresetsCsv(defs.quickPresets.join(", "));
    setOptions(defs.options ? defs.options.map((o) => ({ ...o })) : []);
    if (nextType === "namaz_options") {
      setNamazConfig(normalizeNamazConfigForForm(defs.namazConfig, "five_waqt_rawatib"));
      setBonusEnabled(false);
    }
  };

  const openEditQuestion = (q: TarbiyahQuestion) => {
    const bucket = getQuestionCadenceBucket(q);
    setEditingId(q.id);
    setTitleMl(q.titleMl || "");
    setTitleEn(q.title || "");
    setDescriptionMl(q.descriptionMl || "");
    setTarget(q.target);
    setCadenceBucket(bucket);
    setAnswerType(q.answerType);
    setMaxPoints(
      q.answerType === "stars" && q.pointsPerStar && !(Number(q.maxPoints) > 0)
        ? (q.starCount || 5) * q.pointsPerStar
        : q.maxPoints || 5
    );
    setStarCount(q.starCount || 5);
    setStepSize(q.stepSize || 1);
    setPresetsCsv((q.quickPresets || [0, 5, 10]).join(", "));
    setOptions(q.options ? q.options.map((o) => ({ ...o })) : []);
    setNamazConfig(
      normalizeNamazConfigForForm(
        q.namazConfig,
        q.answerType === "namaz_options" ? "five_waqt" : "five_waqt_rawatib",
        q.options
      )
    );
    setBonusEnabled(q.answerType !== "namaz_options" && Boolean(q.bonusConfig?.enabled));
    setBonusLabelMl(q.bonusConfig?.labelMl || "");
    setBonusPoints(q.bonusConfig?.points || 2);
    setPinned(Boolean(q.pinned));
    setSpecialForm(questionToSpecialFormState(q, defaultDailyHint));
    setSpecialFormError(null);
    setShowAddForm(true);
  };

  const handleSaveQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleMl.trim()) return;

    const specialRes = validateAndBuildQuestionSpecialPayloads(specialForm, target, cadenceBucket);
    if (specialRes.error) {
      setSpecialFormError(specialRes.error);
      return;
    }
    setSpecialFormError(null);

    const sanitizedNamazConfig: TarbiyahNamazConfig | undefined =
      answerType === "namaz_options"
        ? {
            ...namazConfig,
            extraWaqtItems:
              namazConfig.mode === "five_waqt_rawatib"
                ? (namazConfig.extraWaqtItems || [])
                    .map((it) => ({
                      ...it,
                      labelMl: String(it.labelMl || "").trim(),
                      points: Math.max(0.5, Number(it.points) || 1),
                      waqts: Array.isArray(it.waqts) ? it.waqts : [],
                    }))
                    .filter((it) => it.labelMl.length > 0 && it.waqts.length > 0)
                : [],
          }
        : undefined;

    const effectiveOptions: TarbiyahMcqOption[] =
      answerType === "namaz_options" && sanitizedNamazConfig?.mode === "simple"
        ? [
            {
              label: "yes",
              labelMl: "നിസ്കരിച്ചു",
              points: Math.max(0, Number(sanitizedNamazConfig.simplePoints?.yes ?? 10)),
            },
            {
              label: "no",
              labelMl: "ഇല്ല",
              points: Math.max(0, Number(sanitizedNamazConfig.simplePoints?.no ?? 0)),
            },
          ]
        : options;

    const computedMax =
      answerType === "namaz_options"
        ? computeTarbiyahQuestionMaxPoints({
            answerType: "namaz_options",
            namazConfig: sanitizedNamazConfig,
            options: effectiveOptions,
            maxPoints,
          })
        : effectiveOptions.length > 0 && answerType === "checklist_points"
          ? Math.max(
              effectiveOptions.reduce((s, o) => s + Math.max(0, Number(o.points) || 0), 0),
              1
            )
        : effectiveOptions.length > 0 && (answerType === "mcq_points" || answerType === "grade_pills" || answerType === "yes_no")
          ? Math.max(...effectiveOptions.map((o) => Number(o.points) || 0), 1)
          : Math.max(1, Number(maxPoints) || 5);

    const parsedPresets = presetsCsv
      .split(",")
      .map((x) => parseInt(x.trim(), 10))
      .filter((n) => !Number.isNaN(n) && n >= 0);

    onUpdateCycle((prev) => {
      const existing = prev.questions || [];
      const prevQ = editingId ? existing.find((item) => item.id === editingId) : undefined;

      const cadFields = bucketToQuestionCadenceFields(cadenceBucket);
      const nextQ: TarbiyahQuestion = {
        id: editingId || `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        title: titleEn.trim() || titleMl.trim(),
        titleMl: titleMl.trim(),
        ...(descriptionMl.trim() ? { descriptionMl: descriptionMl.trim() } : {}),
        target,
        answerType,
        cadence: cadFields.cadence,
        ...(cadFields.intervalDays ? { intervalDays: cadFields.intervalDays } : {}),
        ...(prevQ?.category ? { category: prevQ.category } : {}),
        ...(specialRes.dailyTimeBySide ? { dailyTimeBySide: specialRes.dailyTimeBySide } : {}),
        ...(specialRes.specialWindow ? { specialWindow: specialRes.specialWindow } : {}),
        maxPoints: computedMax,
        pinned,
        ...(answerType === "stars" ? { starCount } : {}),
        ...(answerType === "slider" || answerType === "numeric" ? { stepSize } : {}),
        ...(answerType === "numeric" && parsedPresets.length > 0 ? { quickPresets: parsedPresets } : {}),
        ...(effectiveOptions.length > 0 ? { options: effectiveOptions } : {}),
        ...(answerType === "namaz_options" && sanitizedNamazConfig ? { namazConfig: sanitizedNamazConfig } : {}),
        ...(answerType !== "namaz_options" && bonusEnabled && bonusPoints > 0
          ? {
              bonusConfig: {
                enabled: true,
                labelMl: bonusLabelMl.trim() || "ബോണസ് പ്രവർത്തനം",
                points: Math.max(1, Number(bonusPoints) || 2),
              },
            }
          : {}),
        order: editingId
          ? prevQ?.order || sortedQuestions.length + 1
          : sortedQuestions.length + 1,
        enabled: editingId ? prevQ?.enabled !== false : true,
      };

      const updated = editingId
        ? existing.map((item) => (item.id === editingId ? nextQ : item))
        : [...existing, nextQ];

      return {
        ...prev,
        questions: updated.map((q, idx) => ({ ...q, order: idx + 1 })),
        updatedAt: new Date().toISOString(),
      };
    });
    resetForm();
  };

  const toggleEnabled = (id: string) => {
    onUpdateCycle((prev) => ({
      ...prev,
      questions: (prev.questions || []).map((q) => (q.id === id ? { ...q, enabled: q.enabled === false } : q)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const moveQuestion = (id: string, dir: -1 | 1) => {
    onUpdateCycle((prev) => {
      const list = [...(prev.questions || [])].sort((a, b) => a.order - b.order);
      const idx = list.findIndex((q) => q.id === id);
      const targetIdx = idx + dir;
      if (idx === -1 || targetIdx < 0 || targetIdx >= list.length) return prev;
      [list[idx], list[targetIdx]] = [list[targetIdx], list[idx]];
      return {
        ...prev,
        questions: list.map((q, i) => ({ ...q, order: i + 1 })),
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const deleteQuestion = (id: string) => {
    onUpdateCycle((prev) => ({
      ...prev,
      questions: (prev.questions || []).filter((q) => q.id !== id).map((q, i) => ({ ...q, order: i + 1 })),
      updatedAt: new Date().toISOString(),
    }));
  };

  const togglePinned = (id: string) => {
    onUpdateCycle((prev) => ({
      ...prev,
      questions: (prev.questions || []).map((q) => (q.id === id ? { ...q, pinned: !q.pinned } : q)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const resetToDefaults = () => {
    onUpdateCycle((prev) => ({
      ...prev,
      questions: cloneTarbiyahQuestions(DEFAULT_TARBIYAH_QUESTIONS),
      updatedAt: new Date().toISOString(),
    }));
  };

  const surfaceCls = themeDark
    ? "bg-slate-900 border-slate-800 text-white"
    : "bg-white border-slate-200 text-slate-900";
  const inputCls = themeDark
    ? "bg-slate-950 border-slate-800 text-white"
    : "bg-slate-50 border-slate-200 text-slate-900";

  return (
    <div id="tarbiyah-field-questions" className="space-y-4">
      {/* Top Toolbar */}
      <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${surfaceCls}`}>
        <div className={`inline-flex p-1 rounded-xl border ${inputCls}`}>
          {[
            { id: "all", label: `എല്ലാം (${sortedQuestions.length})` },
            { id: "parent", label: "രക്ഷിതാക്കൾ" },
            { id: "teacher", label: "ഉസ്താദുമാർ" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTargetFilter(tab.id as "all" | "parent" | "teacher")}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-bold cursor-pointer ${
                targetFilter === tab.id ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={resetToDefaults}
            className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              themeDark ? "border-slate-700 text-slate-300" : "border-slate-200 text-slate-700"
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>ഡിഫോൾട്ട് ചോദ്യങ്ങൾ</span>
          </button>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowAddForm(true);
            }}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>പുതിയ ചോദ്യം ചേർക്കുക</span>
          </button>
        </div>
      </div>

      {/* Add / Edit Question Form */}
      {showAddForm && (
        <form onSubmit={handleSaveQuestion} className={`p-5 rounded-2xl border space-y-4 ${surfaceCls}`}>
          <div className="flex items-center justify-between">
            <h4 className="text-base font-black">
              {editingId ? "ചോദ്യം തിരുത്തുക" : "പുതിയ ചോദ്യം നിർമ്മിക്കുക"}
            </h4>
            <button type="button" onClick={resetForm} className="text-xs font-bold text-slate-500 cursor-pointer">
              അടയ്ക്കുക
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold">ചോദ്യം (മലയാളത്തിൽ) *</label>
              <input
                type="text"
                required
                value={titleMl}
                onChange={(e) => setTitleMl(e.target.value)}
                placeholder="ഉദാ: 5 വക്ത് നിസ്കാരം"
                className={`w-full min-h-[44px] px-3 rounded-xl border text-sm font-bold ${inputCls}`}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold">വിവരണം (ഓപ്ഷണൽ)</label>
              <input
                type="text"
                value={descriptionMl}
                onChange={(e) => setDescriptionMl(e.target.value)}
                placeholder="രക്ഷിതാവിനോ ഉസ്താദിനോ ഉള്ള ചെറിയ നിർദ്ദേശം"
                className={`w-full min-h-[44px] px-3 rounded-xl border text-sm ${inputCls}`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold">ആർക്കാണ്?</label>
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value as TarbiyahQuestionTarget)}
                className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-bold ${inputCls}`}
              >
                <option value="parent">രക്ഷിതാവ്</option>
                <option value="teacher">ഉസ്താദ്</option>
                <option value="both">ഇരുവരും</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold">ആവർത്തന ഇടവേള</label>
              <select
                value={cadenceBucket}
                onChange={(e) => setCadenceBucket(e.target.value as TarbiyahCadenceBucketKey)}
                className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-bold ${inputCls}`}
              >
                {ALL_TARBIYAH_CADENCE_BUCKETS.map((b) => (
                  <option key={b} value={b}>
                    {getCadenceLabelMl(b)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold">ഉത്തര രീതി</label>
              <select
                value={answerType}
                onChange={(e) => handleAnswerTypeSelect(e.target.value as TarbiyahAnswerType)}
                className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-bold ${inputCls}`}
              >
                <option value="stars">നക്ഷത്രങ്ങൾ (1–10)</option>
                <option value="namaz_options">നിസ്കാര ഓപ്ഷനുകൾ</option>
                <option value="mcq_points">ഓപ്ഷനുകൾ (ഒരെണ്ണം തിരഞ്ഞെടുക്കാം)</option>
                <option value="checklist_points">ടിക്ക് ചെക്ക്‌ലിസ്റ്റ് (ഒന്നിലധികം തിരഞ്ഞെടുക്കാം)</option>
                <option value="grade_pills">ഗ്രേഡുകൾ (A+ – D)</option>
                <option value="yes_no">ഉണ്ട് / ഭാഗികം / ഇല്ല</option>
                <option value="slider">സ്ലൈഡർ</option>
                <option value="numeric">നമ്പർ ഇൻപുട്ട്</option>
              </select>
            </div>
          </div>

          {isCustomIntervalBucket(cadenceBucket) && (
            <div className="px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
              {getCadenceLabelMl(cadenceBucket)} ചോദ്യത്തിന് ആരംഭ തീയതി മുതൽ സ്വയം ടാസ്ക് സ്ലോട്ടുകൾ തയ്യാറാകും — ക്രമീകരണങ്ങളിൽ സ്ലോട്ടിന്റെ പേരും (Task 1, Task 2...) തീയതിയും തിരുത്താം.
            </div>
          )}

          <QuestionSpecialWindowEditor
            cadenceBucket={cadenceBucket}
            target={target}
            value={specialForm}
            onChange={setSpecialForm}
            defaultDailyTimes={defaultDailyHint}
            errorMsg={specialFormError}
            onClearError={() => setSpecialFormError(null)}
            themeDark={themeDark}
          />

          {answerType === "stars" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold">എത്ര നക്ഷത്രം (1–10)</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={starCount}
                  onChange={(e) => setStarCount(Math.min(10, Math.max(1, Number(e.target.value) || 5)))}
                  className={`w-full min-h-[44px] px-3 rounded-xl border text-sm font-mono font-bold ${inputCls}`}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold">പരമാവധി പോയിന്റ്</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={maxPoints}
                  onChange={(e) => setMaxPoints(Math.max(1, Number(e.target.value) || 5))}
                  className={`w-full min-h-[44px] px-3 rounded-xl border text-sm font-mono font-bold ${inputCls}`}
                />
              </div>
            </div>
          )}

          {answerType === "namaz_options" && (
            <NamazConfigEditor
              value={namazConfig}
              onChange={setNamazConfig}
              options={options}
              themeDark={themeDark}
              onOpenGuide={() => setShowGuideModal(true)}
            />
          )}

          {(answerType === "slider" || answerType === "numeric") && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold">പരമാവധി പോയിന്റ്</label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={maxPoints}
                    onChange={(e) => setMaxPoints(Math.max(1, Number(e.target.value) || 10))}
                    className={`w-40 min-h-[44px] px-3 rounded-xl border text-sm font-mono font-bold ${inputCls}`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  {showAdvanced ? "അധിക ക്രമീകരണങ്ങൾ മറയ്ക്കുക" : "അധിക ക്രമീകരണങ്ങൾ"}
                </button>
              </div>
              {showAdvanced && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-bold">സ്റ്റെപ്പ് സൈസ്</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={stepSize}
                      onChange={(e) => setStepSize(Math.max(1, Number(e.target.value) || 1))}
                      className={`w-full min-h-[44px] px-3 rounded-xl border text-sm font-mono font-bold ${inputCls}`}
                    />
                  </div>
                  {answerType === "numeric" && (
                    <div className="space-y-1">
                      <label className="block text-xs font-bold">ക്വിക്ക് ബട്ടൺ മൂല്യങ്ങൾ</label>
                      <input
                        type="text"
                        value={presetsCsv}
                        onChange={(e) => setPresetsCsv(e.target.value)}
                        className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-mono ${inputCls}`}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {options.length > 0 && answerType !== "namaz_options" && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="text-xs font-bold block">ഓപ്ഷനുകളും പോയിന്റുകളും</label>
                  {answerType === "checklist_points" && (
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      ടിക്ക് ചെയ്യുന്നവയുടെ പോയിന്റുകൾ കൂടും · ആകെ പരമാവധി:{" "}
                      {options.reduce((s, o) => s + Math.max(0, Number(o.points) || 0), 0)} pt
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setOptions((prev) => [...prev, { label: `opt_${prev.length + 1}`, labelMl: "പുതിയ ഓപ്ഷൻ", points: 5 }])}
                  className="text-xs font-bold text-emerald-600 cursor-pointer"
                >
                  + ഓപ്ഷൻ ചേർക്കുക
                </button>
              </div>
              <div className="space-y-2">
                {options.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={opt.labelMl}
                      onChange={(e) =>
                        setOptions((prev) => prev.map((o, i) => (i === idx ? { ...o, labelMl: e.target.value } : o)))
                      }
                      className={`flex-1 min-h-[44px] px-3 rounded-xl border text-xs font-bold ${inputCls}`}
                    />
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={opt.points}
                      onChange={(e) =>
                        setOptions((prev) => prev.map((o, i) => (i === idx ? { ...o, points: Number(e.target.value) || 0 } : o)))
                      }
                      className={`w-20 min-h-[44px] px-2 rounded-xl border text-xs font-mono font-bold text-center ${inputCls}`}
                    />
                    {options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-800 text-rose-500 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Optional Bonus Config (hidden for namaz_options; custom items handled inside NamazConfigEditor) */}
          {answerType !== "namaz_options" && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={bonusEnabled}
                  onChange={(e) => setBonusEnabled(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600"
                />
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>ബോണസ് പോയിന്റ് ചേർക്കുക (ഉദാ: തഹിയ്യത്തുൽ മസ്ജിദ് +2 pt)</span>
              </label>
              {bonusEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={bonusLabelMl}
                    onChange={(e) => setBonusLabelMl(e.target.value)}
                    placeholder="ബോണസ് പ്രവർത്തനത്തിന്റെ പേര്"
                    className={`sm:col-span-2 min-h-[44px] px-3 rounded-xl border text-xs font-bold ${inputCls}`}
                  />
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={bonusPoints}
                    onChange={(e) => setBonusPoints(Math.max(1, Number(e.target.value) || 2))}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-mono font-bold ${inputCls}`}
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="w-4 h-4 accent-amber-500"
              />
              <Pin className="w-3.5 h-3.5 text-amber-500" />
              <span>പ്രധാന ചോദ്യമായി മുകളിൽ പിൻ ചെയ്യുക</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                റദ്ദാക്കുക
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
              >
                {editingId ? "മാറ്റങ്ങൾ സേവ് ചെയ്യുക" : "ചോദ്യം ചേർക്കുക"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Questions List */}
      <div className={`p-4 sm:p-5 rounded-2xl border space-y-2.5 ${surfaceCls}`}>
        {filteredQuestions.map((q, idx) => {
          const cardId = `tarbiyah-field-question-${q.id}`;
          const isFocused = focusedFieldId === cardId;
          return (
          <div
            key={q.id}
            id={cardId}
            className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
              q.enabled === false ? "opacity-55" : ""
            } ${
              isFocused
                ? "border-rose-500 ring-2 ring-rose-500/30 bg-rose-50/40 dark:bg-rose-950/20"
                : themeDark
                  ? "bg-slate-950 border-slate-800"
                  : "bg-slate-50/70 border-slate-200"
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-sm font-extrabold">
                {q.pinned && <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                <span className="truncate">{q.titleMl}</span>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {q.target === "parent" ? "രക്ഷിതാവ്" : q.target === "teacher" ? "ഉസ്താദ്" : "ഇരുവരും"} · {getCadenceShortMl(getQuestionCadenceBucket(q))} · {answerTypeLabel(q.answerType)} · {computeTarbiyahQuestionMaxPoints(q)} pt
                {q.answerType === "namaz_options" ? ` · ${formatNamazConfigSummaryMl(q.namazConfig)}` : ""}
                {(() => {
                  const summary = formatQuestionDailySummaryMl(cycle, q);
                  return summary ? ` · ${summary}` : "";
                })()}
                {q.answerType !== "namaz_options" && q.bonusConfig?.enabled ? ` (+${q.bonusConfig.points} ബോണസ്)` : ""}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => togglePinned(q.id)}
                title={q.pinned ? "പിൻ ഒഴിവാക്കുക" : "മുകളിൽ പിൻ ചെയ്യുക"}
                className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center cursor-pointer ${
                  q.pinned
                    ? "bg-amber-500 text-white border-amber-400"
                    : "border-slate-300 dark:border-slate-700 text-slate-500"
                }`}
              >
                <Pin className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => toggleEnabled(q.id)}
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                  q.enabled !== false
                    ? "bg-emerald-600 text-white border-emerald-500"
                    : "border-slate-300 dark:border-slate-700 text-slate-500"
                }`}
              >
                {q.enabled !== false ? "സജീവം" : "നിർത്തി"}
              </button>
              <button
                type="button"
                onClick={() => openEditQuestion(q)}
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                  themeDark ? "border-slate-700 text-slate-200" : "border-slate-200 text-slate-700 bg-white"
                }`}
              >
                എഡിറ്റ്
              </button>
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => moveQuestion(q.id, -1)}
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center cursor-pointer disabled:opacity-30"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={idx === filteredQuestions.length - 1}
                onClick={() => moveQuestion(q.id, 1)}
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center cursor-pointer disabled:opacity-30"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => deleteQuestion(q.id)}
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-800 text-rose-600 flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          );
        })}
      </div>

      <TarbiyahSadarNamazGuideModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        lang="ml"
      />
    </div>
  );
}

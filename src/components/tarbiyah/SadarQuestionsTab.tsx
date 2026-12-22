import React, { useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Pin,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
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

type ConfirmAction =
  | { kind: "reset_defaults" }
  | { kind: "delete_question"; id: string; titleMl: string };

export default function SadarQuestionsTab({
  cycle,
  onUpdateCycle,
  focusedFieldId = null,
  themeDark = false,
}: SadarQuestionsTabProps) {
  const [targetFilter, setTargetFilter] = useState<"all" | "parent" | "teacher">("all");
  const [showAddForm, setShowAddForm] = useState(false);

  const formRef = useRef<HTMLFormElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  // Add / Edit form state (string drafts for numeric fields so users can clear & retype smoothly on mobile)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleMl, setTitleMl] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [descriptionMl, setDescriptionMl] = useState("");
  const [target, setTarget] = useState<TarbiyahQuestionTarget>("parent");
  const [cadenceBucket, setCadenceBucket] = useState<TarbiyahCadenceBucketKey>("term");
  const [answerType, setAnswerType] = useState<TarbiyahAnswerType>("stars");
  const [maxPointsInput, setMaxPointsInput] = useState("5");
  const [starCountInput, setStarCountInput] = useState("5");
  const [stepSizeInput, setStepSizeInput] = useState("1");
  const [presetsCsv, setPresetsCsv] = useState("0, 5, 10, 15, 20");
  const [options, setOptions] = useState<TarbiyahMcqOption[]>([]);
  const [optionPointDrafts, setOptionPointDrafts] = useState<string[]>([]);
  const [namazConfig, setNamazConfig] = useState<TarbiyahNamazConfig>(() =>
    createDefaultNamazConfig("five_waqt_rawatib")
  );
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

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
  const [bonusPointsInput, setBonusPointsInput] = useState("2");
  const [pinned, setPinned] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [specialForm, setSpecialForm] = useState<QuestionSpecialFormState>(() =>
    createEmptyQuestionSpecialFormState(defaultDailyHint)
  );
  const [specialFormError, setSpecialFormError] = useState<string | null>(null);

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedbackMsg(null);
    }, 3200);
  };

  const scrollToForm = (focusTitle = false) => {
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      if (focusTitle) {
        window.setTimeout(() => titleInputRef.current?.focus({ preventScroll: true }), 260);
      }
    }, 40);
  };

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

  const setOptionsSynced = (next: TarbiyahMcqOption[]) => {
    setOptions(next);
    setOptionPointDrafts(next.map((o) => String(o.points ?? 0)));
  };

  const resetForm = () => {
    setEditingId(null);
    setTitleMl("");
    setTitleEn("");
    setDescriptionMl("");
    setTarget("parent");
    setCadenceBucket("term");
    setAnswerType("stars");
    setMaxPointsInput("5");
    setStarCountInput("5");
    setStepSizeInput("1");
    setPresetsCsv("0, 5, 10, 15, 20");
    setOptionsSynced([]);
    setNamazConfig(createDefaultNamazConfig("five_waqt_rawatib"));
    setBonusEnabled(false);
    setBonusLabelMl("");
    setBonusPointsInput("2");
    setPinned(false);
    setShowAdvanced(false);
    setSpecialForm(createEmptyQuestionSpecialFormState(defaultDailyHint));
    setSpecialFormError(null);
    setFormError(null);
    setShowAddForm(false);
  };

  const handleAnswerTypeSelect = (nextType: TarbiyahAnswerType) => {
    setAnswerType(nextType);
    setFormError(null);
    const defs = createQuestionDefaultsForType(nextType);
    if (defs.cadence) {
      setCadenceBucket(
        getQuestionCadenceBucket({ cadence: defs.cadence, intervalDays: defs.intervalDays })
      );
    }
    if (defs.maxPoints !== undefined) setMaxPointsInput(String(defs.maxPoints));
    if (defs.starCount !== undefined) setStarCountInput(String(defs.starCount));
    if (defs.stepSize !== undefined) setStepSizeInput(String(defs.stepSize));
    if (defs.quickPresets) setPresetsCsv(defs.quickPresets.join(", "));
    setOptionsSynced(defs.options ? defs.options.map((o) => ({ ...o })) : []);
    if (nextType === "namaz_options") {
      setNamazConfig(normalizeNamazConfigForForm(defs.namazConfig, "five_waqt_rawatib"));
      setBonusEnabled(false);
    }
  };

  const openNewQuestion = () => {
    resetForm();
    setShowAddForm(true);
    scrollToForm(true);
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
    const effMax =
      q.answerType === "stars" && q.pointsPerStar && !(Number(q.maxPoints) > 0)
        ? (q.starCount || 5) * q.pointsPerStar
        : q.maxPoints || 5;
    setMaxPointsInput(String(effMax));
    setStarCountInput(String(q.starCount || 5));
    setStepSizeInput(String(q.stepSize || 1));
    setPresetsCsv((q.quickPresets || [0, 5, 10]).join(", "));
    setOptionsSynced(q.options ? q.options.map((o) => ({ ...o })) : []);
    setNamazConfig(
      normalizeNamazConfigForForm(
        q.namazConfig,
        q.answerType === "namaz_options" ? "five_waqt" : "five_waqt_rawatib",
        q.options
      )
    );
    setBonusEnabled(q.answerType !== "namaz_options" && Boolean(q.bonusConfig?.enabled));
    setBonusLabelMl(q.bonusConfig?.labelMl || "");
    setBonusPointsInput(String(q.bonusConfig?.points || 2));
    setPinned(Boolean(q.pinned));
    setSpecialForm(questionToSpecialFormState(q, defaultDailyHint));
    setSpecialFormError(null);
    setFormError(null);
    setShowAddForm(true);
    scrollToForm(false);
  };

  const parsePositive = (raw: string, fallback: number, min: number, max: number) => {
    const n = Number(raw);
    if (!raw.trim() || !Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };

  const handleSaveQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleMl.trim()) {
      setFormError("ദയവായി ചോദ്യത്തിന്റെ പേര് മലയാളത്തിൽ നൽകുക.");
      titleInputRef.current?.focus();
      return;
    }

    const specialRes = validateAndBuildQuestionSpecialPayloads(specialForm, target, cadenceBucket);
    if (specialRes.error) {
      setSpecialFormError(specialRes.error);
      setFormError(specialRes.error);
      return;
    }
    setSpecialFormError(null);
    setFormError(null);

    const parsedMaxPoints = parsePositive(maxPointsInput, 5, 1, 500);
    const parsedStarCount = Math.round(parsePositive(starCountInput, 5, 1, 10));
    const parsedStepSize = Math.round(parsePositive(stepSizeInput, 1, 1, 50));
    const parsedBonusPoints = parsePositive(bonusPointsInput, 2, 1, 50);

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

    const normalizedOptions = options.map((o, i) => {
      const raw = optionPointDrafts[i];
      const n = raw !== undefined && raw.trim() !== "" ? Number(raw) : Number(o.points);
      return { ...o, points: Number.isFinite(n) && n >= 0 ? n : 0 };
    });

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
        : normalizedOptions;

    const computedMax =
      answerType === "namaz_options"
        ? computeTarbiyahQuestionMaxPoints({
            answerType: "namaz_options",
            namazConfig: sanitizedNamazConfig,
            options: effectiveOptions,
            maxPoints: parsedMaxPoints,
          })
        : effectiveOptions.length > 0 && answerType === "checklist_points"
          ? Math.max(
              effectiveOptions.reduce((s, o) => s + Math.max(0, Number(o.points) || 0), 0),
              1
            )
          : effectiveOptions.length > 0 &&
              (answerType === "mcq_points" ||
                answerType === "grade_pills" ||
                answerType === "yes_no")
            ? Math.max(...effectiveOptions.map((o) => Number(o.points) || 0), 1)
            : Math.max(1, parsedMaxPoints);

    const parsedPresets = presetsCsv
      .split(",")
      .map((x) => parseInt(x.trim(), 10))
      .filter((n) => !Number.isNaN(n) && n >= 0);

    const wasEditing = Boolean(editingId);
    const savedTitle = titleMl.trim();

    onUpdateCycle((prev) => {
      const existing = prev.questions || [];
      const prevQ = editingId ? existing.find((item) => item.id === editingId) : undefined;

      const cadFields = bucketToQuestionCadenceFields(cadenceBucket);
      const nextQ: TarbiyahQuestion = {
        id: editingId || `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        title: titleEn.trim() || savedTitle,
        titleMl: savedTitle,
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
        ...(answerType === "stars" ? { starCount: parsedStarCount } : {}),
        ...(answerType === "slider" || answerType === "numeric" ? { stepSize: parsedStepSize } : {}),
        ...(answerType === "numeric" && parsedPresets.length > 0
          ? { quickPresets: parsedPresets }
          : {}),
        ...(effectiveOptions.length > 0 ? { options: effectiveOptions } : {}),
        ...(answerType === "namaz_options" && sanitizedNamazConfig
          ? { namazConfig: sanitizedNamazConfig }
          : {}),
        ...(answerType !== "namaz_options" && bonusEnabled && parsedBonusPoints > 0
          ? {
              bonusConfig: {
                enabled: true,
                labelMl: bonusLabelMl.trim() || "ബോണസ് പ്രവർത്തനം",
                points: parsedBonusPoints,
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
    showFeedback(
      wasEditing ? `"${savedTitle}" അപ്ഡേറ്റ് ചെയ്തു.` : `"${savedTitle}" ലിസ്റ്റിലേക്ക് ചേർത്തു.`
    );
  };

  const toggleEnabled = (id: string) => {
    onUpdateCycle((prev) => ({
      ...prev,
      questions: (prev.questions || []).map((q) =>
        q.id === id ? { ...q, enabled: q.enabled === false } : q
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  // Swaps with the neighbor INSIDE the currently displayed filtered list so Up/Down always moves visibly.
  const moveQuestion = (id: string, dir: -1 | 1) => {
    const visibleIdx = filteredQuestions.findIndex((q) => q.id === id);
    const neighbor = filteredQuestions[visibleIdx + dir];
    if (visibleIdx === -1 || !neighbor) return;

    onUpdateCycle((prev) => {
      const list = sortQuestionsPinnedFirst(prev.questions || []);
      const idxA = list.findIndex((q) => q.id === id);
      const idxB = list.findIndex((q) => q.id === neighbor.id);
      if (idxA === -1 || idxB === -1) return prev;
      [list[idxA], list[idxB]] = [list[idxB], list[idxA]];
      return {
        ...prev,
        questions: list.map((q, i) => ({ ...q, order: i + 1 })),
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const executeConfirmedAction = () => {
    if (!confirmAction) return;
    if (confirmAction.kind === "delete_question") {
      const { id, titleMl: removedTitle } = confirmAction;
      onUpdateCycle((prev) => ({
        ...prev,
        questions: (prev.questions || [])
          .filter((q) => q.id !== id)
          .map((q, i) => ({ ...q, order: i + 1 })),
        updatedAt: new Date().toISOString(),
      }));
      if (editingId === id) resetForm();
      showFeedback(`"${removedTitle}" നീക്കം ചെയ്തു.`);
    } else if (confirmAction.kind === "reset_defaults") {
      onUpdateCycle((prev) => ({
        ...prev,
        questions: cloneTarbiyahQuestions(DEFAULT_TARBIYAH_QUESTIONS),
        updatedAt: new Date().toISOString(),
      }));
      resetForm();
      showFeedback("ഡിഫോൾട്ട് ചോദ്യങ്ങൾ പുനഃസ്ഥാപിച്ചു.");
    }
    setConfirmAction(null);
  };

  const togglePinned = (id: string) => {
    onUpdateCycle((prev) => ({
      ...prev,
      questions: (prev.questions || []).map((q) =>
        q.id === id ? { ...q, pinned: !q.pinned } : q
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const surfaceCls = themeDark
    ? "bg-slate-900 border-slate-800 text-white"
    : "bg-white border-slate-200 text-slate-900";
  const inputCls = themeDark
    ? "bg-slate-950 border-slate-800 text-white focus:border-emerald-500"
    : "bg-slate-50 border-slate-200 text-slate-900 focus:border-emerald-600";

  return (
    <div id="tarbiyah-field-questions" className="space-y-4">
      {/* Top Toolbar */}
      <div
        className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${surfaceCls}`}
      >
        <div className={`grid grid-cols-3 sm:inline-flex p-1 rounded-xl border w-full sm:w-auto ${inputCls}`}>
          {[
            { id: "all", label: `എല്ലാം (${sortedQuestions.length})` },
            { id: "parent", label: "രക്ഷിതാക്കൾ" },
            { id: "teacher", label: "ഉസ്താദുമാർ" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTargetFilter(tab.id as "all" | "parent" | "teacher")}
              className={`min-h-[42px] px-2 sm:px-3.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap truncate transition ${
                targetFilter === tab.id
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setConfirmAction({ kind: "reset_defaults" })}
            className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              themeDark
                ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                : "border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>ഡിഫോൾട്ട്</span>
          </button>
          <button
            type="button"
            onClick={openNewQuestion}
            className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>പുതിയ ചോദ്യം ചേർക്കുക</span>
          </button>
        </div>
      </div>

      {/* Action feedback toast/banner */}
      {feedbackMsg && (
        <div className="px-4 py-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 text-xs sm:text-sm font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="break-words">{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg cursor-pointer shrink-0"
            aria-label="അടയ്ക്കുക"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Add / Edit Question Form */}
      {showAddForm && (
        <form
          ref={formRef}
          onSubmit={handleSaveQuestion}
          noValidate
          className={`scroll-mt-28 p-4 sm:p-5 rounded-2xl border space-y-4 ${surfaceCls}`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <h4 className="text-base font-black">
              {editingId ? "ചോദ്യം തിരുത്തുക" : "പുതിയ ചോദ്യം നിർമ്മിക്കുക"}
            </h4>
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center justify-center gap-1 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
              <span>അടയ്ക്കുക</span>
            </button>
          </div>

          {formError && (
            <div className="p-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs font-bold text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold">ചോദ്യം (മലയാളത്തിൽ) *</label>
              <input
                ref={titleInputRef}
                type="text"
                value={titleMl}
                onChange={(e) => {
                  setTitleMl(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="ഉദാ: 5 വക്ത് നിസ്കാരം"
                className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-sm font-bold outline-none ${inputCls}`}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold">വിവരണം (ഓപ്ഷണൽ)</label>
              <input
                type="text"
                value={descriptionMl}
                onChange={(e) => setDescriptionMl(e.target.value)}
                placeholder="രക്ഷിതാവിനോ ഉസ്താദിനോ ഉള്ള ചെറിയ നിർദ്ദേശം"
                className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-sm outline-none ${inputCls}`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold">ആർക്കാണ്?</label>
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value as TarbiyahQuestionTarget)}
                className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-xs font-bold outline-none ${inputCls}`}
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
                className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-xs font-bold outline-none ${inputCls}`}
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
                className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-xs font-bold outline-none ${inputCls}`}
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
            <div className="px-3 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-bold text-emerald-800 dark:text-emerald-300">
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
            onClearError={() => {
              setSpecialFormError(null);
              if (formError === specialFormError) setFormError(null);
            }}
            themeDark={themeDark}
          />

          {answerType === "stars" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold">എത്ര നക്ഷത്രം (1–10)</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={10}
                  value={starCountInput}
                  onChange={(e) => setStarCountInput(e.target.value)}
                  onBlur={() =>
                    setStarCountInput(String(Math.round(parsePositive(starCountInput, 5, 1, 10))))
                  }
                  className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-sm font-mono font-bold tabular-nums ${inputCls}`}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold">പരമാവധി പോയിന്റ്</label>
                <input
                  type="number"
                  inputMode="decimal"
                  min={1}
                  max={500}
                  step="any"
                  value={maxPointsInput}
                  onChange={(e) => setMaxPointsInput(e.target.value)}
                  onBlur={() =>
                    setMaxPointsInput(String(parsePositive(maxPointsInput, 5, 1, 500)))
                  }
                  className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-sm font-mono font-bold tabular-nums ${inputCls}`}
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
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold">പരമാവധി പോയിന്റ്</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={1}
                    max={500}
                    step="any"
                    value={maxPointsInput}
                    onChange={(e) => setMaxPointsInput(e.target.value)}
                    onBlur={() =>
                      setMaxPointsInput(String(parsePositive(maxPointsInput, 10, 1, 500)))
                    }
                    className={`w-full sm:w-40 min-h-[44px] px-3 rounded-xl border text-base sm:text-sm font-mono font-bold tabular-nums ${inputCls}`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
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
                      inputMode="numeric"
                      min={1}
                      max={50}
                      value={stepSizeInput}
                      onChange={(e) => setStepSizeInput(e.target.value)}
                      onBlur={() =>
                        setStepSizeInput(String(Math.round(parsePositive(stepSizeInput, 1, 1, 50))))
                      }
                      className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-sm font-mono font-bold tabular-nums ${inputCls}`}
                    />
                  </div>
                  {answerType === "numeric" && (
                    <div className="space-y-1">
                      <label className="block text-xs font-bold">ക്വിക്ക് ബട്ടൺ മൂല്യങ്ങൾ</label>
                      <input
                        type="text"
                        value={presetsCsv}
                        onChange={(e) => setPresetsCsv(e.target.value)}
                        placeholder="0, 5, 10, 15"
                        className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-xs font-mono ${inputCls}`}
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
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      ടിക്ക് ചെയ്യുന്നവയുടെ പോയിന്റുകൾ കൂടും · ആകെ:{" "}
                      {options.reduce((s, o, i) => {
                        const raw = optionPointDrafts[i];
                        const n =
                          raw !== undefined && raw.trim() !== "" ? Number(raw) : Number(o.points);
                        return s + (Number.isFinite(n) ? Math.max(0, n) : 0);
                      }, 0)}{" "}
                      pt
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = options.length + 1;
                    setOptions((prev) => [
                      ...prev,
                      { label: `opt_${nextIdx}`, labelMl: "പുതിയ ഓപ്ഷൻ", points: 5 },
                    ]);
                    setOptionPointDrafts((prev) => [...prev, "5"]);
                  }}
                  className="min-h-[44px] px-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 cursor-pointer whitespace-nowrap"
                >
                  + ഓപ്ഷൻ ചേർക്കുക
                </button>
              </div>
              <div className="flex items-center gap-2 px-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                <span className="flex-1 min-w-0">ഓപ്ഷൻ പേര്</span>
                <span className="w-20 text-center shrink-0">പോയിന്റ്</span>
                {options.length > 2 && <span className="w-[44px] shrink-0" />}
              </div>
              <div className="space-y-2">
                {options.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={opt.labelMl}
                      onChange={(e) =>
                        setOptions((prev) =>
                          prev.map((o, i) => (i === idx ? { ...o, labelMl: e.target.value } : o))
                        )
                      }
                      aria-label={`ഓപ്ഷൻ ${idx + 1} പേര്`}
                      className={`min-w-0 flex-1 min-h-[44px] px-3 rounded-xl border text-base sm:text-xs font-bold ${inputCls}`}
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={200}
                      step="any"
                      value={optionPointDrafts[idx] ?? String(opt.points)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setOptionPointDrafts((prev) =>
                          prev.map((v, i) => (i === idx ? raw : v))
                        );
                        const num = Number(raw);
                        if (raw.trim() !== "" && Number.isFinite(num)) {
                          setOptions((prev) =>
                            prev.map((o, i) =>
                              i === idx ? { ...o, points: Math.max(0, num) } : o
                            )
                          );
                        }
                      }}
                      onBlur={() => {
                        const raw = optionPointDrafts[idx] ?? "";
                        const num = raw.trim() !== "" ? Number(raw) : 0;
                        const safe = Number.isFinite(num) ? Math.max(0, num) : 0;
                        setOptionPointDrafts((prev) =>
                          prev.map((v, i) => (i === idx ? String(safe) : v))
                        );
                        setOptions((prev) =>
                          prev.map((o, i) => (i === idx ? { ...o, points: safe } : o))
                        );
                      }}
                      aria-label={`ഓപ്ഷൻ ${idx + 1} പോയിന്റ്`}
                      className={`w-20 min-h-[44px] px-2 rounded-xl border text-base sm:text-xs font-mono font-bold text-center tabular-nums shrink-0 ${inputCls}`}
                    />
                    {options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          setOptions((prev) => prev.filter((_, i) => i !== idx));
                          setOptionPointDrafts((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        aria-label={`ഓപ്ഷൻ ${idx + 1} നീക്കം ചെയ്യുക`}
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-800 text-rose-500 flex items-center justify-center cursor-pointer shrink-0"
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
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <label className="flex items-center gap-2.5 min-h-[44px] text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={bonusEnabled}
                  onChange={(e) => setBonusEnabled(e.target.checked)}
                  className="w-5 h-5 accent-emerald-600 shrink-0"
                />
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                <span>ബോണസ് പോയിന്റ് ചേർക്കുക (ഉദാ: തഹിയ്യത്തുൽ മസ്ജിദ് +2 pt)</span>
              </label>
              {bonusEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      ബോണസ് പ്രവർത്തനത്തിന്റെ പേര്
                    </label>
                    <input
                      type="text"
                      value={bonusLabelMl}
                      onChange={(e) => setBonusLabelMl(e.target.value)}
                      placeholder="ഉദാ: തഹിയ്യത്തുൽ മസ്ജിദ്"
                      className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-xs font-bold ${inputCls}`}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      ബോണസ് പോയിന്റ്
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={1}
                      max={50}
                      step="any"
                      value={bonusPointsInput}
                      onChange={(e) => setBonusPointsInput(e.target.value)}
                      onBlur={() =>
                        setBonusPointsInput(String(parsePositive(bonusPointsInput, 2, 1, 50)))
                      }
                      className={`w-full min-h-[44px] px-3 rounded-xl border text-base sm:text-xs font-mono font-bold tabular-nums ${inputCls}`}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="flex items-center gap-2.5 min-h-[44px] text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="w-5 h-5 accent-amber-500 shrink-0"
              />
              <Pin className="w-4 h-4 text-amber-500 shrink-0" />
              <span>പ്രധാന ചോദ്യമായി മുകളിൽ പിൻ ചെയ്യുക</span>
            </label>
            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2">
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                റദ്ദാക്കുക
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold cursor-pointer whitespace-nowrap"
              >
                {editingId ? "മാറ്റങ്ങൾ സേവ്" : "ചോദ്യം ചേർക്കുക"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Questions List */}
      <div className={`p-3.5 sm:p-5 rounded-2xl border space-y-2.5 ${surfaceCls}`}>
        {filteredQuestions.length === 0 ? (
          <div className="py-8 px-4 text-center space-y-3">
            <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
              {targetFilter === "all"
                ? "ഇതുവരെ ചോദ്യങ്ങളൊന്നും ചേർത്തിട്ടില്ല."
                : `${targetFilter === "parent" ? "രക്ഷിതാക്കൾക്കുള്ള" : "ഉസ്താദുമാർക്കുള്ള"} ചോദ്യങ്ങളൊന്നും ഈ ടേമിൽ ഇല്ല.`}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {targetFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => setTargetFilter("all")}
                  className={`min-h-[44px] px-4 rounded-xl border text-xs font-bold cursor-pointer ${
                    themeDark
                      ? "border-slate-700 text-slate-200"
                      : "border-slate-300 text-slate-700 bg-white"
                  }`}
                >
                  എല്ലാ ചോദ്യങ്ങളും കാണുക
                </button>
              )}
              <button
                type="button"
                onClick={openNewQuestion}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>പുതിയ ചോദ്യം ചേർക്കുക</span>
              </button>
            </div>
          </div>
        ) : (
          filteredQuestions.map((q, idx) => {
            const cardId = `tarbiyah-field-question-${q.id}`;
            const isFocused = focusedFieldId === cardId || editingId === q.id;
            const dailySummary = formatQuestionDailySummaryMl(cycle, q);
            return (
              <div
                key={q.id}
                id={cardId}
                className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                  q.enabled === false ? "opacity-60" : ""
                } ${
                  isFocused
                    ? "border-emerald-500 ring-2 ring-emerald-500/25 bg-emerald-50/40 dark:bg-emerald-950/20"
                    : themeDark
                      ? "bg-slate-950 border-slate-800"
                      : "bg-slate-50/70 border-slate-200"
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start gap-1.5 text-sm font-extrabold leading-snug">
                    {q.pinned && <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />}
                    <span className="break-words">{q.titleMl}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      {q.target === "parent" ? "രക്ഷിതാവ്" : q.target === "teacher" ? "ഉസ്താദ്" : "ഇരുവരും"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{getCadenceShortMl(getQuestionCadenceBucket(q))}</span>
                    <span aria-hidden="true">·</span>
                    <span>{answerTypeLabel(q.answerType)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {computeTarbiyahQuestionMaxPoints(q)} pt
                    </span>
                    {q.answerType !== "namaz_options" && q.bonusConfig?.enabled && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 dark:text-amber-400 font-semibold">
                          +{q.bonusConfig.points} ബോണസ്
                        </span>
                      </>
                    )}
                  </div>
                  {(q.answerType === "namaz_options" || dailySummary) && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 break-words tabular-nums">
                      {[
                        q.answerType === "namaz_options"
                          ? formatNamazConfigSummaryMl(q.namazConfig)
                          : "",
                        dailySummary || "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/70 dark:border-slate-800/70">
                  <button
                    type="button"
                    onClick={() => togglePinned(q.id)}
                    title={q.pinned ? "പിൻ ഒഴിവാക്കുക" : "മുകളിൽ പിൻ ചെയ്യുക"}
                    aria-label={q.pinned ? "പിൻ ഒഴിവാക്കുക" : "മുകളിൽ പിൻ ചെയ്യുക"}
                    className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center cursor-pointer ${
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
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap ${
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
                    className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap ${
                      themeDark
                        ? "border-slate-700 text-slate-200"
                        : "border-slate-200 text-slate-700 bg-white"
                    }`}
                  >
                    എഡിറ്റ്
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveQuestion(q.id, -1)}
                    aria-label="മുകളിലേക്ക് മാറ്റുക"
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center cursor-pointer disabled:opacity-30"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === filteredQuestions.length - 1}
                    onClick={() => moveQuestion(q.id, 1)}
                    aria-label="താഴേക്ക് മാറ്റുക"
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center cursor-pointer disabled:opacity-30"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        kind: "delete_question",
                        id: q.id,
                        titleMl: q.titleMl,
                      })
                    }
                    aria-label="ചോദ്യം നീക്കം ചെയ്യുക"
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-800 text-rose-600 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Confirmation Dialog (Delete Question / Reset Defaults) */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className={`w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border p-5 space-y-4 shadow-2xl ${surfaceCls}`}
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="space-y-1.5">
              <h4 className="text-base font-black">
                {confirmAction.kind === "reset_defaults"
                  ? "ഡിഫോൾട്ട് ചോദ്യങ്ങൾ പുനഃസ്ഥാപിക്കണോ?"
                  : "ഈ ചോദ്യം നീക്കം ചെയ്യണോ?"}
              </h4>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {confirmAction.kind === "reset_defaults"
                  ? "നിലവിലുള്ള എല്ലാ ചോദ്യങ്ങളും മാറി ഡിഫോൾട്ട് മാതൃക ചോദ്യങ്ങൾ വരും. സേവ് ബട്ടൺ അമർത്തുന്നത് വരെ ഇത് ഫോണിൽ മാത്രമേ മാറൂ."
                  : `"${confirmAction.titleMl}" എന്ന ചോദ്യം ലിസ്റ്റിൽ നിന്ന് നീക്കം ചെയ്യും.`}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold cursor-pointer"
              >
                വേണ്ട
              </button>
              <button
                type="button"
                onClick={executeConfirmedAction}
                className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
              >
                {confirmAction.kind === "reset_defaults" ? "പുനഃസ്ഥാപിക്കുക" : "നീക്കം ചെയ്യുക"}
              </button>
            </div>
          </div>
        </div>
      )}

      <TarbiyahSadarNamazGuideModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        lang="ml"
      />
    </div>
  );
}

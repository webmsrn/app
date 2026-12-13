import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  AlertTriangle,
  CheckCircle2,
  Flag,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  Sparkles,
  BookOpen,
  ShieldCheck,
} from "lucide-react";
import { Student } from "../types";
import {
  ALL_CLASSES_1_TO_12,
  KiddiesSplitMode,
  MadrasaTeam,
  MeeladCategoryRule,
  MeeladGenderTrack,
  MeeladRuleConfig,
  MeeladRuleMode,
  TEAM_FLAG_PALETTE,
  TeamGenderScope,
  TeamSpiritConfig,
  applyKiddiesSplitMode,
  ensureTeamsForGenderMode,
  evaluateStudentMeeladCategory,
  formatIsoDateDDMMYYYY,
  getCategoryOptionsForGender,
  getStoredMadrasaTeams,
  getStoredMeeladRuleConfig,
  getStoredTeamSpiritConfig,
  getTeamsByScope,
  propagateTeamRenameToStudents,
  recalculateStudentsMeeladCategories,
  resizeMadrasaTeamsByScope,
  saveStoredMadrasaTeams,
  saveStoredMeeladRuleConfig,
  saveStoredTeamSpiritConfig,
} from "../utils/meeladTeamEngine";

interface MeeladTeamSettingsPanelProps {
  students: Student[];
  onUpsertStudents: (upserted: Student[]) => void;
  onUpdateAutoMeeladFlag?: (enabled: boolean) => void;
  showToast?: (msg: string) => void;
  section?: "meelad" | "teams" | "all";
  embedded?: boolean;
  isDark?: boolean;
  readOnly?: boolean;
}

interface PendingConfirmAction {
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: "emerald" | "amber" | "rose";
  onConfirm: () => void;
  onCancel?: () => void;
}

const MODE_OPTIONS: {
  id: MeeladRuleMode;
  titleMl: string;
  descMl: string;
}[] = [
  {
    id: "class_and_dob",
    titleMl: "മുസാബഖ നിയമപ്രകാരം (ക്ലാസ് + പ്രായം/DOB)",
    descMl: "SKIMVB സ്റ്റാൻഡേർഡ് — പ്രായപരിധി കടന്നവരെ കട്ട്-ഓഫ് ഇൻസ്പെക്ടറിൽ കാണിക്കും.",
  },
  {
    id: "class_only",
    titleMl: "ക്ലാസ് മാത്രം (പ്രായപരിധി ഇല്ലാതെ)",
    descMl: "ജനനത്തീയതി നോക്കാതെ കുട്ടി പഠിക്കുന്ന ക്ലാസ് മാത്രം അടിസ്ഥാനമാക്കി നിശ്ചയിക്കും.",
  },
  {
    id: "dob_only",
    titleMl: "ജനനത്തീയതി (DOB) മാത്രം",
    descMl: "ക്ലാസ് പരിഗണിക്കാതെ ജനനത്തീയതി കട്ട്-ഓഫ് പ്രകാരം മാത്രം നിശ്ചയിക്കും.",
  },
  {
    id: "manual",
    titleMl: "മാനുവൽ (സദർ നേരിട്ട് തിരഞ്ഞെടുക്കുന്നത്)",
    descMl: "ഓട്ടോ-കണക്കുകൂട്ടൽ വേണ്ട; ഓരോ കുട്ടിക്കും നേരിട്ട് കാറ്റഗറി നൽകാം.",
  },
];

export default function MeeladTeamSettingsPanel({
  students,
  onUpsertStudents,
  onUpdateAutoMeeladFlag,
  showToast,
  section = "all",
  embedded = false,
  isDark = false,
  readOnly = false,
}: MeeladTeamSettingsPanelProps) {
  const [ruleConfig, setRuleConfig] = useState<MeeladRuleConfig>(() =>
    getStoredMeeladRuleConfig()
  );
  const [activeGenderTab, setActiveGenderTab] = useState<MeeladGenderTrack>("male");

  const [teams, setTeams] = useState<MadrasaTeam[]>(() => getStoredMadrasaTeams());
  const [spiritConfig, setSpiritConfig] = useState<TeamSpiritConfig>(() =>
    getStoredTeamSpiritConfig()
  );
  const [activeTeamGenderTab, setActiveTeamGenderTab] = useState<MeeladGenderTrack>("male");

  const [statusNote, setStatusNote] = useState<string>("");
  const [showAddRuleForm, setShowAddRuleForm] = useState<boolean>(false);
  const [newRuleNameMl, setNewRuleNameMl] = useState<string>("");
  const [newRuleCutoff, setNewRuleCutoff] = useState<string>("");
  const [newRuleClasses, setNewRuleClasses] = useState<string[]>([]);

  // Draft input maps so typing is smooth and confirmation pops on commit/blur
  const [draftRuleNames, setDraftRuleNames] = useState<Record<string, string>>({});
  const [draftRuleCutoffs, setDraftRuleCutoffs] = useState<Record<string, string>>({});
  const [draftTeamNames, setDraftTeamNames] = useState<Record<string, string>>({});
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);

  // Sync across multiple mounted instances and cloud pull updates
  useEffect(() => {
    const syncFromStorage = () => {
      const nextRules = getStoredMeeladRuleConfig();
      const nextTeams = getStoredMadrasaTeams();
      const nextSpirit = getStoredTeamSpiritConfig();
      setRuleConfig((prev) =>
        JSON.stringify(prev) === JSON.stringify(nextRules) ? prev : nextRules
      );
      setTeams((prev) =>
        JSON.stringify(prev) === JSON.stringify(nextTeams) ? prev : nextTeams
      );
      setSpiritConfig((prev) =>
        JSON.stringify(prev) === JSON.stringify(nextSpirit) ? prev : nextSpirit
      );
    };
    window.addEventListener("madrasa_hub_sync", syncFromStorage);
    window.addEventListener("storage", syncFromStorage);
    return () => {
      window.removeEventListener("madrasa_hub_sync", syncFromStorage);
      window.removeEventListener("storage", syncFromStorage);
    };
  }, []);

  // Clear stale draft entries when rules/teams change externally
  useEffect(() => {
    setDraftRuleNames({});
    setDraftRuleCutoffs({});
  }, [ruleConfig.rules]);

  useEffect(() => {
    setDraftTeamNames({});
  }, [teams]);

  const activeScopeForTeams: TeamGenderScope = spiritConfig.separateGenderTeams
    ? activeTeamGenderTab
    : "all";

  const visibleTeams = useMemo(
    () => getTeamsByScope(teams, activeScopeForTeams),
    [teams, activeScopeForTeams]
  );

  const maleRulesCount = useMemo(
    () => ruleConfig.rules.filter((r) => r.genderScope === "male").length,
    [ruleConfig.rules]
  );
  const femaleRulesCount = useMemo(
    () => ruleConfig.rules.filter((r) => r.genderScope === "female").length,
    [ruleConfig.rules]
  );

  const visibleRules = useMemo(
    () =>
      ruleConfig.rules
        .filter((r) => r.genderScope === activeGenderTab)
        .sort((a, b) => a.order - b.order),
    [ruleConfig.rules, activeGenderTab]
  );

  const showNotice = (msg: string) => {
    setStatusNote(msg);
    if (showToast) showToast(msg);
    setTimeout(() => {
      setStatusNote((prev) => (prev === msg ? "" : prev));
    }, 4500);
  };

  const onStudentsChange = (nextStudents: Student[], toastMessage?: string) => {
    onUpsertStudents(nextStudents);
    if (toastMessage) showNotice(toastMessage);
  };

  const persistRuleConfig = (next: MeeladRuleConfig, notice?: string) => {
    setRuleConfig(next);
    saveStoredMeeladRuleConfig(next);
    if (onUpdateAutoMeeladFlag) {
      onUpdateAutoMeeladFlag(next.mode !== "manual");
    }
    if (notice) showNotice(notice);
  };

  const handleModeChange = (mode: MeeladRuleMode) => {
    if (readOnly || ruleConfig.mode === mode) return;
    const picked = MODE_OPTIONS.find((o) => o.id === mode);
    setPendingConfirm({
      title: `മീലാദ് കാറ്റഗറി രീതി "${picked?.titleMl || mode}" എന്നതിലേക്ക് മാറ്റണോ?`,
      description:
        "ഈ മാറ്റത്തിന് ശേഷം ആവശ്യമെങ്കിൽ 'എല്ലാ കുട്ടികളിലും അപ്ലൈ ചെയ്യുക' അമർത്തി നിലവിലുള്ള കുട്ടികളുടെ കാറ്റഗറി പുതുക്കാം.",
      confirmLabel: "സ്ഥിരീകരിച്ച് മാറ്റുക",
      onConfirm: () => {
        const next: MeeladRuleConfig = {
          ...ruleConfig,
          mode,
          updatedAt: new Date().toISOString(),
        };
        persistRuleConfig(next, "മീലാദ് കാറ്റഗറി നിയമം അപ്‌ഡേറ്റ് ചെയ്തു.");
      },
    });
  };

  const handleKiddiesSplitChange = (splitMode: KiddiesSplitMode) => {
    if (readOnly || ruleConfig.kiddiesSplitMode === splitMode) return;
    setPendingConfirm({
      title:
        splitMode === "split_1_2"
          ? "കിഡ്ഡീസ് 1 & കിഡ്ഡീസ് 2 എന്നിങ്ങനെ 2 കാറ്റഗറികൾ ആക്കണോ?"
          : "1, 2 ക്ലാസ്സുകൾക്ക് 'കിഡ്ഡീസ്' എന്ന ഒരൊറ്റ കാറ്റഗറി ആക്കണോ?",
      description:
        splitMode === "split_1_2"
          ? "ക്ലാസ് 1-ന് കിഡ്ഡീസ് 1-ഉം, ക്ലാസ് 2-ന് കിഡ്ഡീസ് 2-ഉം ആയി ആൺകുട്ടികളുടെ ലിസ്റ്റിൽ മാറ്റും."
          : "കിഡ്ഡീസ് 1 & 2 എന്നിവ സംയോജിപ്പിച്ച് 'കിഡ്ഡീസ്' എന്ന ഒരൊറ്റ കാറ്റഗറിയാക്കും.",
      confirmLabel: "സ്ഥിരീകരിക്കുക",
      onConfirm: () => {
        const next = applyKiddiesSplitMode(ruleConfig, splitMode);
        persistRuleConfig(
          next,
          splitMode === "split_1_2"
            ? "കിഡ്ഡീസ് 1 (ക്ലാസ് I), കിഡ്ഡീസ് 2 (ക്ലാസ് II) എന്നിങ്ങനെ 2 കാറ്റഗറികളായി ക്രമീകരിച്ചു."
            : "1, 2 ക്ലാസ്സുകൾക്ക് 'കിഡ്ഡീസ്' എന്ന ഒരൊറ്റ കാറ്റഗറിയായി ക്രമീകരിച്ചു."
        );
      },
    });
  };

  const handleRuleUpdate = (
    ruleId: string,
    patch: Partial<MeeladCategoryRule>,
    notice?: string
  ) => {
    const next: MeeladRuleConfig = {
      ...ruleConfig,
      rules: ruleConfig.rules.map((r) =>
        r.id === ruleId ? { ...r, ...patch } : r
      ),
      updatedAt: new Date().toISOString(),
    };
    persistRuleConfig(next, notice);
  };

  const commitRuleNameDraft = (rule: MeeladCategoryRule) => {
    if (readOnly) return;
    const draft = draftRuleNames[rule.id];
    if (draft === undefined) return;
    const trimmed = draft.trim();
    if (!trimmed || trimmed === rule.nameMl) {
      setDraftRuleNames((prev) => {
        const copy = { ...prev };
        delete copy[rule.id];
        return copy;
      });
      return;
    }
    setPendingConfirm({
      title: `"${rule.nameMl}" എന്ന കാറ്റഗറി പേര് "${trimmed}" എന്ന് മാറ്റണോ?`,
      description: "ഈ പുതിയ പേര് മീലാദ് റൂൾ ലിസ്റ്റിൽ സംരക്ഷിക്കപ്പെടും.",
      confirmLabel: "പേര് മാറ്റുക",
      onConfirm: () => {
        handleRuleUpdate(
          rule.id,
          {
            nameMl: trimmed,
            name: rule.nameEn ? `${trimmed} (${rule.nameEn})` : trimmed,
          },
          `കാറ്റഗറി പേര് "${trimmed}" ആയി സംരക്ഷിച്ചു.`
        );
      },
      onCancel: () => {
        setDraftRuleNames((prev) => {
          const copy = { ...prev };
          delete copy[rule.id];
          return copy;
        });
      },
    });
  };

  const commitRuleCutoffChange = (rule: MeeladCategoryRule, nextIso: string) => {
    if (readOnly) return;
    const normalizedNext = nextIso || undefined;
    if ((rule.cutoffDate || "") === (normalizedNext || "")) return;

    setPendingConfirm({
      title: `"${rule.nameMl}" കട്ട്-ഓഫ് തീയതി മാറ്റണോ?`,
      description: normalizedNext
        ? `പുതിയ കട്ട്-ഓഫ് തീയതി: ${formatIsoDateDDMMYYYY(normalizedNext)} മുതൽ ജനിച്ചവർ.`
        : `"${rule.nameMl}" കാറ്റഗറിയുടെ കട്ട്-ഓഫ് തീയതി ഒഴിവാക്കും.`,
      confirmLabel: "തീയതി സ്ഥിരീകരിക്കുക",
      onConfirm: () => {
        handleRuleUpdate(
          rule.id,
          { cutoffDate: normalizedNext },
          `"${rule.nameMl}" കട്ട്-ഓഫ് തീയതി അപ്‌ഡേറ്റ് ചെയ്തു.`
        );
      },
      onCancel: () => {
        setDraftRuleCutoffs((prev) => {
          const copy = { ...prev };
          delete copy[rule.id];
          return copy;
        });
      },
    });
  };

  const toggleClassOnRule = (ruleId: string, cls: string) => {
    if (readOnly) return;
    const target = ruleConfig.rules.find((r) => r.id === ruleId);
    if (!target) return;
    const exists = target.classes.includes(cls);
    const nextClasses = exists
      ? target.classes.filter((c) => c !== cls)
      : [...target.classes, cls].sort(
          (a, b) =>
            parseInt(a.replace(/\D/g, ""), 10) - parseInt(b.replace(/\D/g, ""), 10)
        );

    setPendingConfirm({
      title: exists
        ? `"${target.nameMl}" കാറ്റഗറിയിൽ നിന്ന് ${cls} ഒഴിവാക്കണോ?`
        : `"${target.nameMl}" കാറ്റഗറിയിലേക്ക് ${cls} ചേർക്കണോ?`,
      description: "ക്ലാസ് മാറ്റം കാറ്റഗറി റൂളിൽ ഉടൻ സംരക്ഷിക്കപ്പെടും.",
      confirmLabel: "സ്ഥിരീകരിക്കുക",
      onConfirm: () => {
        handleRuleUpdate(
          ruleId,
          { classes: nextClasses },
          `"${target.nameMl}" ക്ലാസ് പട്ടിക പുതുക്കി.`
        );
      },
    });
  };

  const handleDeleteRule = (rule: MeeladCategoryRule) => {
    if (readOnly) return;
    setPendingConfirm({
      title: `"${rule.nameMl}" കാറ്റഗറി നീക്കം ചെയ്യണോ?`,
      description: `${
        rule.genderScope === "male" ? "ആൺകുട്ടികളുടെ" : "പെൺകുട്ടികളുടെ"
      } കാറ്റഗറി ലിസ്റ്റിൽ നിന്ന് ഈ വിഭാഗം സ്ഥിരമായി നീക്കം ചെയ്യും.`,
      confirmLabel: "നീക്കം ചെയ്യുക",
      tone: "rose",
      onConfirm: () => {
        const next: MeeladRuleConfig = {
          ...ruleConfig,
          rules: ruleConfig.rules.filter((r) => r.id !== rule.id),
          updatedAt: new Date().toISOString(),
        };
        persistRuleConfig(next, `"${rule.nameMl}" കാറ്റഗറി നീക്കം ചെയ്തു.`);
      },
    });
  };

  const handleAddCustomRule = () => {
    if (readOnly) return;
    const trimmed = newRuleNameMl.trim();
    if (!trimmed) {
      showNotice("ദയവായി കാറ്റഗറിയുടെ പേര് നൽകുക.");
      return;
    }
    const genderLabel =
      activeGenderTab === "male" ? "ആൺകുട്ടികളുടെ" : "പെൺകുട്ടികളുടെ";
    setPendingConfirm({
      title: `${genderLabel} ലിസ്റ്റിലേക്ക് "${trimmed}" ചേർക്കണോ?`,
      description:
        newRuleClasses.length > 0
          ? `തിരഞ്ഞെടുത്ത ക്ലാസുകൾ: ${newRuleClasses.join(", ")}`
          : "ക്ലാസുകൾ തിരഞ്ഞെടുത്തിട്ടില്ല; പിന്നീട് ടേബിളിൽ നിന്ന് നൽകാം.",
      confirmLabel: "സ്ഥിരീകരിച്ച് ചേർക്കുക",
      onConfirm: () => {
        const scopeRules = ruleConfig.rules.filter(
          (r) => r.genderScope === activeGenderTab
        );
        const newRule: MeeladCategoryRule = {
          id: `${activeGenderTab}_custom_${Date.now()}`,
          name: trimmed,
          nameMl: trimmed,
          nameEn: trimmed,
          genderScope: activeGenderTab,
          classes: newRuleClasses,
          cutoffDate: newRuleCutoff || undefined,
          order: scopeRules.length + 1,
        };
        const next: MeeladRuleConfig = {
          ...ruleConfig,
          rules: [...ruleConfig.rules, newRule],
          updatedAt: new Date().toISOString(),
        };
        persistRuleConfig(next, `${genderLabel} ലിസ്റ്റിൽ "${trimmed}" ചേർത്തു.`);
        setNewRuleNameMl("");
        setNewRuleCutoff("");
        setNewRuleClasses([]);
        setShowAddRuleForm(false);
      },
    });
  };

  const handleRecalculateAllStudents = (overrideManual = false) => {
    if (readOnly) return;
    setPendingConfirm({
      title: "എല്ലാ കുട്ടികളിലും പുതിയ മീലാദ് നിയമം അപ്ലൈ ചെയ്യണോ?",
      description: `ആകെ ${students.length} കുട്ടികളുടെ കാറ്റഗറി നിലവിലെ നിയമപ്രകാരം പുതുക്കും. സദർ മാനുവലായി ലോക്ക് ചെയ്ത കുട്ടികളിൽ മാറ്റം വരില്ല.`,
      confirmLabel: "എല്ലാവരിലും അപ്ലൈ ചെയ്യുക",
      onConfirm: () => {
        const { updatedStudents, changedCount } =
          recalculateStudentsMeeladCategories(students, ruleConfig, {
            overrideManual,
          });
        onStudentsChange(
          updatedStudents,
          changedCount > 0
            ? `${changedCount} കുട്ടികളുടെ മീലാദ് കാറ്റഗറി പുതുക്കി.`
            : "എല്ലാ കുട്ടികളുടെയും കാറ്റഗറി ഇതിനകം കൃത്യമാണ്."
        );
      },
    });
  };

  // Live Cutoff Exception Inspector
  const cutoffExceptions = useMemo(() => {
    if (ruleConfig.mode !== "class_and_dob") return [];
    return students
      .map((st) => ({
        student: st,
        evaluation: evaluateStudentMeeladCategory(st, ruleConfig),
      }))
      .filter((item) => item.evaluation.isCutoffException);
  }, [students, ruleConfig]);

  const handleStudentManualCategoryOverride = (
    student: Student,
    newCategory: string
  ) => {
    if (readOnly || !newCategory || newCategory === (student.festivalCategory || "")) return;
    setPendingConfirm({
      title: `${student.name} എന്ന കുട്ടിയുടെ കാറ്റഗറി മാറ്റണോ?`,
      description: `പുതിയ കാറ്റഗറി: "${newCategory}" (സദർ മാനുവൽ ലോക്ക് ആയി സംരക്ഷിക്കും).`,
      confirmLabel: "മാറ്റം സംരക്ഷിക്കുക",
      tone: "amber",
      onConfirm: () => {
        const updated = students.map((st) =>
          st.id === student.id
            ? {
                ...st,
                festivalCategory: newCategory,
                festivalCategoryManual: true,
                updatedAt: new Date().toISOString(),
              }
            : st
        );
        onStudentsChange(
          updated,
          `${student.name}-ന്റെ കാറ്റഗറി "${newCategory}" ആയി സംരക്ഷിച്ചു.`
        );
      },
    });
  };

  // Team Studio handlers (with Confirmation)
  const handleSeparateGenderTeamsToggle = (separate: boolean) => {
    if (readOnly || spiritConfig.separateGenderTeams === separate) return;
    setPendingConfirm({
      title: separate
        ? "ആൺകുട്ടികൾക്കും പെൺകുട്ടികൾക്കും വെവ്വേറെ ടീം പേരുകൾ ആക്കണോ?"
        : "ആൺകുട്ടികൾക്കും പെൺകുട്ടികൾക്കും ഒരേ പൊതു ടീം പേരുകൾ ആക്കണോ?",
      description: separate
        ? "ആൺകുട്ടികളുടെ ടീമുകളും പെൺകുട്ടികളുടെ ടീമുകളും വെവ്വേറെ പേരുകളിലും നിറങ്ങളിലും സെറ്റ് ചെയ്യാം."
        : "എല്ലാ കുട്ടികൾക്കുമായി പൊതുവായ ടീം A, B, C... ലിസ്റ്റ് ഉപയോഗിക്കും.",
      confirmLabel: "സ്ഥിരീകരിക്കുക",
      onConfirm: () => {
        const nextSpirit: TeamSpiritConfig = {
          ...spiritConfig,
          separateGenderTeams: separate,
        };
        setSpiritConfig(nextSpirit);
        saveStoredTeamSpiritConfig(nextSpirit);

        const ensured = ensureTeamsForGenderMode(teams, separate);
        setTeams(ensured);
        saveStoredMadrasaTeams(ensured);

        showNotice(
          separate
            ? "ആൺകുട്ടികൾക്കും പെൺകുട്ടികൾക്കും വെവ്വേറെ ടീം പേരുകൾ സജ്ജമാക്കി."
            : "ആൺകുട്ടികൾക്കും പെൺകുട്ടികൾക്കും പൊതുവായ ടീം പേരുകൾ സജ്ജമാക്കി."
        );
      },
    });
  };

  const handleTeamCountChange = (count: number) => {
    if (readOnly || count === visibleTeams.length) return;
    const scopeLabel =
      activeScopeForTeams === "male"
        ? "ആൺകുട്ടികളുടെ ടീമുകളുടെ എണ്ണം"
        : activeScopeForTeams === "female"
        ? "പെൺകുട്ടികളുടെ ടീമുകളുടെ എണ്ണം"
        : "ടീമുകളുടെ എണ്ണം";

    setPendingConfirm({
      title: `${scopeLabel} ${count} ആയി മാറ്റണോ?`,
      description:
        count < visibleTeams.length
          ? `അവസാനത്തെ ${visibleTeams.length - count} ടീമുകൾ ലിസ്റ്റിൽ നിന്ന് കുറയും.`
          : `${count} ടീമുകളായി വികസിപ്പിക്കും.`,
      confirmLabel: "സ്ഥിരീകരിക്കുക",
      tone: count < visibleTeams.length ? "amber" : "emerald",
      onConfirm: () => {
        const next = resizeMadrasaTeamsByScope(teams, activeScopeForTeams, count);
        setTeams(next);
        saveStoredMadrasaTeams(next);
        showNotice(`${scopeLabel} ${count} ആയി ക്രമീകരിച്ചു.`);
      },
    });
  };

  const commitTeamNameDraft = (team: MadrasaTeam) => {
    if (readOnly) return;
    const draft = draftTeamNames[team.id];
    if (draft === undefined) return;
    const trimmed = draft.trim();
    if (!trimmed || trimmed === team.name) {
      setDraftTeamNames((prev) => {
        const copy = { ...prev };
        delete copy[team.id];
        return copy;
      });
      return;
    }

    setPendingConfirm({
      title: `"${team.name}" എന്ന ടീമിന്റെ പേര് "${trimmed}" എന്ന് മാറ്റണോ?`,
      description:
        "ഈ ടീമിൽ ഇതിനകം ചേർത്തിട്ടുള്ള എല്ലാ കുട്ടികളുടെയും പ്രൊഫൈലിൽ പുതിയ പേര് തനിയെ അപ്‌ഡേറ്റ് ആകും.",
      confirmLabel: "പേര് മാറ്റുക",
      onConfirm: () => {
        const nextTeams = teams.map((t) =>
          t.id === team.id ? { ...t, name: trimmed } : t
        );
        setTeams(nextTeams);
        saveStoredMadrasaTeams(nextTeams);

        const { updatedStudents, changedCount } = propagateTeamRenameToStudents(
          students,
          team.id,
          team.name,
          trimmed,
          team.genderScope
        );
        if (changedCount > 0) {
          onStudentsChange(
            updatedStudents,
            `"${trimmed}" എന്ന പുതിയ പേര് ${changedCount} കുട്ടികളിൽ തനിയെ അപ്‌ഡേറ്റ് ചെയ്തു.`
          );
        } else {
          showNotice(`ടീം പേര് "${trimmed}" ആയി സംരക്ഷിച്ചു.`);
        }
      },
      onCancel: () => {
        setDraftTeamNames((prev) => {
          const copy = { ...prev };
          delete copy[team.id];
          return copy;
        });
      },
    });
  };

  const handleTeamColorChange = (team: MadrasaTeam, hex: string) => {
    if (readOnly || team.flagColor.toLowerCase() === hex.toLowerCase()) return;
    setPendingConfirm({
      title: `"${team.name}" ടീമിന്റെ ഫ്ലാഗ് നിറം മാറ്റണോ?`,
      description: "സ്കോർബോർഡിലും ടീം ലിസ്റ്റിലും പുതിയ നിറം പ്രതിഫലിക്കും.",
      confirmLabel: "നിറം മാറ്റുക",
      onConfirm: () => {
        const nextTeams = teams.map((t) =>
          t.id === team.id ? { ...t, flagColor: hex } : t
        );
        setTeams(nextTeams);
        saveStoredMadrasaTeams(nextTeams);
        showNotice(`"${team.name}" ടീമിന്റെ നിറം അപ്‌ഡേറ്റ് ചെയ്തു.`);
      },
    });
  };

  const handleSpiritToggle = (key: "enableInResults" | "enableInTarbiyah") => {
    if (readOnly) return;
    const nextEnabled = !spiritConfig[key];
    const targetName =
      key === "enableInResults" ? "പരീക്ഷാ റിസൾട്ട്" : "തർബിയ്യത്ത് സ്കോർ";
    setPendingConfirm({
      title: `${targetName}-ൽ ടീം സ്പിരിറ്റ് സ്കോർബോർഡ് ${
        nextEnabled ? "ഓൺ" : "ഓഫ്"
      } ചെയ്യണോ?`,
      description: nextEnabled
        ? `${targetName} പേജിൽ ഓരോ ടീമിന്റെയും ശരാശരി സ്കോറും റാങ്കും കാണിക്കാൻ തുടങ്ങും.`
        : `${targetName} പേജിൽ നിന്ന് ടീം സ്കോർബോർഡ് മറയ്ക്കും.`,
      confirmLabel: nextEnabled ? "ഓൺ ചെയ്യുക" : "ഓഫ് ചെയ്യുക",
      onConfirm: () => {
        const next: TeamSpiritConfig = {
          ...spiritConfig,
          [key]: nextEnabled,
          hasAnsweredPrompt: true,
        };
        setSpiritConfig(next);
        saveStoredTeamSpiritConfig(next);
        showNotice(
          `${targetName} ടീം സ്പിരിറ്റ് സ്കോർബോർഡ് ${
            nextEnabled ? "ഓൺ" : "ഓഫ്"
          } ചെയ്തു.`
        );
      },
    });
  };

  const cardBg = isDark
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-200 text-slate-900";
  const subCardBg = isDark
    ? "bg-slate-950/70 border-slate-800"
    : "bg-slate-50 border-slate-200";
  const mutedText = isDark ? "text-slate-400" : "text-slate-600";

  return (
    <div className="space-y-6">
      {statusNote && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{statusNote}</span>
        </div>
      )}

      {/* ================================================================ */}
      {/* SECTION 1: MEELAD CATEGORY RULE ENGINE                           */}
      {/* ================================================================ */}
      {(section === "all" || section === "meelad") && (
      <div className={embedded ? "space-y-5" : `p-4 sm:p-5 rounded-2xl border space-y-5 ${cardBg}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <Award className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>മീലാദ് കാറ്റഗറി റൂൾ സെറ്റിംഗ്സ്</span>
            </h3>
            <p className={`text-xs mt-1 ${mutedText}`}>
              ആൺകുട്ടികൾക്കും പെൺകുട്ടികൾക്കും വെവ്വേറെ കാറ്റഗറികൾ (ഓരോ വിഭാഗത്തിനും സ്വന്തം ജനറൽ ഉൾപ്പെടെ) ഇവിടെ ക്രമീകരിക്കാം.
            </p>
          </div>
          {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleRecalculateAllStudents(false)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>എല്ലാ കുട്ടികളിലും അപ്ലൈ ചെയ്യുക</span>
            </button>
          </div>
          )}
        </div>

        {/* QUESTION 1: DOB vs CLASS ONLY */}
        <div className={`p-3.5 rounded-xl border space-y-2.5 ${subCardBg}`}>
          <div>
            <p className="text-xs font-extrabold flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-600 text-white text-[10px] font-black shrink-0">
                1
              </span>
              <span>മുസാബഖ നിയമപ്രകാരം പ്രായം (DOB) പരിഗണിക്കണോ? അതോ ക്ലാസ് മാത്രം മതിയോ?</span>
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {MODE_OPTIONS.map((opt) => {
              const active = ruleConfig.mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={readOnly}
                  onClick={() => handleModeChange(opt.id)}
                  className={`text-left p-3 rounded-xl border transition ${
                    readOnly ? "opacity-75 cursor-not-allowed" : "cursor-pointer"
                  } ${
                    active
                      ? "bg-emerald-50 border-emerald-500 text-emerald-950 ring-1 ring-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100"
                      : isDark
                      ? "bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-200"
                      : "bg-white border-slate-200 hover:border-slate-300 text-slate-800"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold leading-snug">{opt.titleMl}</span>
                    {active && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                  </div>
                  <p className={`text-[11px] mt-1 leading-relaxed ${mutedText}`}>
                    {opt.descMl}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* QUESTION 2: KIDDIES COMBINED vs KIDDIES 1 & 2 */}
        <div className={`p-3.5 rounded-xl border space-y-2.5 ${subCardBg}`}>
          <p className="text-xs font-extrabold flex items-center gap-1.5">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-600 text-white text-[10px] font-black shrink-0">
              2
            </span>
            <span>1, 2 ക്ലാസ്സുകളിലെ കിഡ്ഡീസ് എങ്ങനെ വേണം?</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={readOnly}
              onClick={() => handleKiddiesSplitChange("combined")}
              className={`text-left p-3 rounded-xl border transition ${
                readOnly ? "opacity-75 cursor-not-allowed" : "cursor-pointer"
              } ${
                ruleConfig.kiddiesSplitMode === "combined"
                  ? "bg-emerald-50 border-emerald-500 text-emerald-950 ring-1 ring-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100"
                  : isDark
                  ? "bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-200"
                  : "bg-white border-slate-200 hover:border-slate-300 text-slate-800"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">
                  ഒരൊറ്റ കിഡ്ഡീസ് (ക്ലാസ് 1 & 2 ഒരുമിച്ച്)
                </span>
                {ruleConfig.kiddiesSplitMode === "combined" && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
              </div>
              <p className={`text-[11px] mt-1 ${mutedText}`}>
                1-ഉം 2-ഉം ക്ലാസ്സുകളിലെ കുട്ടികൾക്ക് ഒരുമിച്ച് 'കിഡ്ഡീസ്' കാറ്റഗറി.
              </p>
            </button>

            <button
              type="button"
              disabled={readOnly}
              onClick={() => handleKiddiesSplitChange("split_1_2")}
              className={`text-left p-3 rounded-xl border transition ${
                readOnly ? "opacity-75 cursor-not-allowed" : "cursor-pointer"
              } ${
                ruleConfig.kiddiesSplitMode === "split_1_2"
                  ? "bg-emerald-50 border-emerald-500 text-emerald-950 ring-1 ring-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100"
                  : isDark
                  ? "bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-200"
                  : "bg-white border-slate-200 hover:border-slate-300 text-slate-800"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">
                  കിഡ്ഡീസ് 1 & കിഡ്ഡീസ് 2 (2 കാറ്റഗറികൾ)
                </span>
                {ruleConfig.kiddiesSplitMode === "split_1_2" && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
              </div>
              <p className={`text-[11px] mt-1 ${mutedText}`}>
                ക്ലാസ് 1-ന് 'കിഡ്ഡീസ് 1', ക്ലാസ് 2-ന് 'കിഡ്ഡീസ് 2' എന്നിങ്ങനെ വെവ്വേറെ.
              </p>
            </button>
          </div>
        </div>

        {/* BOYS | GIRLS TAB TOGGLE + SINGLE ADD BUTTON */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div
            className={`inline-flex p-1 rounded-xl border ${
              isDark ? "bg-slate-950 border-slate-800" : "bg-slate-100 border-slate-200"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setActiveGenderTab("male");
                setShowAddRuleForm(false);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                activeGenderTab === "male"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : isDark
                  ? "text-slate-300 hover:text-white"
                  : "text-slate-700 hover:text-slate-900"
              }`}
            >
              👦 ആൺകുട്ടികൾ ({maleRulesCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveGenderTab("female");
                setShowAddRuleForm(false);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                activeGenderTab === "female"
                  ? "bg-rose-600 text-white shadow-2xs"
                  : isDark
                  ? "text-slate-300 hover:text-white"
                  : "text-slate-700 hover:text-slate-900"
              }`}
            >
              👧 പെൺകുട്ടികൾ ({femaleRulesCount})
            </button>
          </div>

          {!readOnly && (
          <button
            type="button"
            onClick={() => setShowAddRuleForm((v) => !v)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              activeGenderTab === "male"
                ? "bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200"
                : "bg-rose-50 hover:bg-rose-100 border-rose-300 text-rose-900 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200"
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              + പുതിയ കാറ്റഗറി ചേർക്കുക ({activeGenderTab === "male" ? "ആൺകുട്ടികൾ" : "പെൺകുട്ടികൾ"})
            </span>
          </button>
          )}
        </div>

        {/* Add Custom Category Inline Form */}
        {!readOnly && showAddRuleForm && (
          <div className={`p-3.5 rounded-xl border space-y-3 ${subCardBg}`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold block mb-1">
                  പുതിയ കാറ്റഗറി പേര് ({activeGenderTab === "male" ? "ആൺകുട്ടികൾ" : "പെൺകുട്ടികൾ"})
                </label>
                <input
                  type="text"
                  value={newRuleNameMl}
                  onChange={(e) => setNewRuleNameMl(e.target.value)}
                  placeholder="ഉദാ: കിഡ്ഡീസ് / സൂപ്പർ സീനിയർ"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold block mb-1">
                  കട്ട്-ഓഫ് തീയതി (ഓപ്ഷണൽ)
                </label>
                <input
                  type="date"
                  value={newRuleCutoff}
                  onChange={(e) => setNewRuleCutoff(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono outline-none focus:border-emerald-500"
                />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1.5">ഉൾപ്പെടുന്ന ക്ലാസുകൾ:</label>
              <div className="flex flex-wrap gap-1.5">
                {ALL_CLASSES_1_TO_12.map((cls) => {
                  const selected = newRuleClasses.includes(cls);
                  return (
                    <button
                      key={cls}
                      type="button"
                      onClick={() =>
                        setNewRuleClasses((prev) =>
                          prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
                        )
                      }
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        selected
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {cls.replace("Class ", "")}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAddCustomRule}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                ചേർക്കുക
              </button>
              <button
                type="button"
                onClick={() => setShowAddRuleForm(false)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                റദ്ദാക്കുക
              </button>
            </div>
          </div>
        )}

        {/* CLEAN 4-COLUMN EDITABLE RULES TABLE (NO 'വിഭാഗം' & NO 'പ്രായം' COLUMN) */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left border-collapse min-w-[540px]">
            <thead>
              <tr
                className={`text-[11px] font-extrabold border-b ${
                  isDark
                    ? "bg-slate-950 border-slate-800 text-slate-400"
                    : "bg-slate-50 border-slate-200 text-slate-600"
                }`}
              >
                <th className="py-2.5 px-3">
                  കാറ്റഗറി ({activeGenderTab === "male" ? "ആൺകുട്ടികൾ" : "പെൺകുട്ടികൾ"})
                </th>
                <th className="py-2.5 px-3">ക്ലാസുകൾ</th>
                <th className="py-2.5 px-3">
                  കട്ട്-ഓഫ് തീയതി (DOB)
                  {ruleConfig.mode === "class_only" && (
                    <span className="ml-1 font-normal opacity-75">(ക്ലാസ് മാത്രം മോഡ്)</span>
                  )}
                </th>
                <th className="py-2.5 px-3 text-right">നീക്കം</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {visibleRules.map((rule) => {
                const nameVal =
                  draftRuleNames[rule.id] !== undefined
                    ? draftRuleNames[rule.id]
                    : rule.nameMl;
                const cutoffVal =
                  draftRuleCutoffs[rule.id] !== undefined
                    ? draftRuleCutoffs[rule.id]
                    : rule.cutoffDate || "";

                return (
                  <tr key={rule.id} className="align-top">
                    <td className="py-2.5 px-3 min-w-[160px]">
                      <input
                        type="text"
                        value={nameVal}
                        disabled={readOnly}
                        onChange={(e) =>
                          setDraftRuleNames((prev) => ({
                            ...prev,
                            [rule.id]: e.target.value,
                          }))
                        }
                        onBlur={() => commitRuleNameDraft(rule)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.currentTarget.blur();
                          }
                        }}
                        className="w-full px-2 py-1 rounded-lg border border-transparent hover:border-slate-300 focus:border-emerald-500 bg-transparent font-bold outline-none disabled:hover:border-transparent"
                      />
                      {rule.notesMl && (
                        <p className={`text-[10px] px-2 mt-0.5 leading-snug ${mutedText}`}>
                          {rule.notesMl}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 px-3 min-w-[200px]">
                      <div className="flex flex-wrap gap-1">
                        {ALL_CLASSES_1_TO_12.map((cls) => {
                          const active = rule.classes.includes(cls);
                          return (
                            <button
                              key={cls}
                              type="button"
                              disabled={readOnly}
                              onClick={() => toggleClassOnRule(rule.id, cls)}
                              className={`w-6 h-6 rounded-md text-[10px] font-mono font-bold border transition ${
                                readOnly ? "cursor-not-allowed" : "cursor-pointer"
                              } ${
                                active
                                  ? activeGenderTab === "male"
                                    ? "bg-emerald-600 text-white border-emerald-600"
                                    : "bg-rose-600 text-white border-rose-600"
                                  : isDark
                                  ? "bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-200"
                                  : "bg-white border-slate-200 text-slate-400 hover:text-slate-700"
                              }`}
                              title={cls}
                            >
                              {cls.replace("Class ", "")}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="date"
                        value={cutoffVal}
                        disabled={readOnly || ruleConfig.mode === "class_only" || ruleConfig.mode === "manual"}
                        onChange={(e) => {
                          const nextDate = e.target.value;
                          setDraftRuleCutoffs((prev) => ({
                            ...prev,
                            [rule.id]: nextDate,
                          }));
                          commitRuleCutoffChange(rule, nextDate);
                        }}
                        className={`px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono outline-none focus:border-emerald-500 ${
                          readOnly || ruleConfig.mode === "class_only" || ruleConfig.mode === "manual"
                            ? "opacity-45 cursor-not-allowed"
                            : ""
                        }`}
                      />
                      {rule.cutoffDate && ruleConfig.mode !== "class_only" && (
                        <div className={`text-[10px] font-mono mt-0.5 ${mutedText}`}>
                          {formatIsoDateDDMMYYYY(rule.cutoffDate)} മുതൽ
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {!readOnly ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteRule(rule)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                          title="നീക്കം ചെയ്യുക"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* LIVE CUTOFF EXCEPTION INSPECTOR */}
        {ruleConfig.mode === "class_and_dob" && (
          <div
            className={`p-4 rounded-xl border space-y-3 ${
              cutoffExceptions.length > 0
                ? isDark
                  ? "bg-amber-950/20 border-amber-800/60"
                  : "bg-amber-50/70 border-amber-200"
                : subCardBg
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {cutoffExceptions.length > 0 ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                <h4 className="text-xs font-extrabold">
                  കട്ട്-ഓഫ് ഇൻസ്പെക്ടർ — പ്രായപരിധി കടന്ന കുട്ടികൾ ({cutoffExceptions.length} പേർ)
                </h4>
              </div>
              {cutoffExceptions.length > 0 && (
                <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  ഓരോ കുട്ടിയും വരുന്ന അടുത്ത കാറ്റഗറി കണ്ട് സദറിന് നേരിട്ട് മാറ്റാം
                </span>
              )}
            </div>

            {cutoffExceptions.length === 0 ? (
              <p className={`text-xs ${mutedText}`}>
                നിലവിൽ എല്ലാ കുട്ടികളും അവരവരുടെ ക്ലാസ് കട്ട്-ഓഫ് പ്രായപരിധിക്കുള്ളിലാണ്.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-amber-200 dark:border-amber-900/60 bg-white dark:bg-slate-900">
                <table className="w-full text-left border-collapse min-w-[620px]">
                  <thead>
                    <tr className="text-[11px] font-bold bg-amber-50/80 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200 border-b border-amber-200 dark:border-amber-900/50">
                      <th className="py-2 px-3">കുട്ടിയുടെ പേര് & ക്ലാസ്</th>
                      <th className="py-2 px-3">ജനനത്തീയതി</th>
                      <th className="py-2 px-3">ക്ലാസ് പ്രകാരം</th>
                      <th className="py-2 px-3">അടുത്ത യോഗ്യത (മുസാബഖ)</th>
                      <th className="py-2 px-3">സദറിന്റെ തീരുമാനം (മാറ്റാം)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                    {cutoffExceptions.map(({ student, evaluation }) => {
                      const currentCat =
                        student.festivalCategory || evaluation.suggestedNextCategory;
                      const genderOptions = getCategoryOptionsForGender(
                        ruleConfig,
                        student.gender
                      );
                      return (
                        <tr key={student.id}>
                          <td className="py-2 px-3 font-bold">
                            <div>
                              {student.name}{" "}
                              <span className="text-[10px] font-semibold opacity-70">
                                ({student.gender === "Female" ? "പെൺ" : "ആൺ"})
                              </span>
                            </div>
                            <div className={`text-[10px] font-mono ${mutedText}`}>
                              {student.classLevel} {student.division || ""} · #{student.rollNo}
                            </div>
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px]">
                            {student.dob || "—"}
                          </td>
                          <td className="py-2 px-3 text-[11px] text-slate-500">
                            {evaluation.classCategory || "—"}
                          </td>
                          <td className="py-2 px-3">
                            <span className="font-bold text-amber-800 dark:text-amber-300">
                              {evaluation.suggestedNextCategory}
                            </span>
                            <div className={`text-[10px] ${mutedText}`}>
                              {evaluation.exceptionReasonMl}
                            </div>
                          </td>
                          <td className="py-2 px-3">
                            <select
                              value={currentCat}
                              disabled={readOnly}
                              onChange={(e) =>
                                handleStudentManualCategoryOverride(
                                  student,
                                  e.target.value
                                )
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold outline-none focus:border-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                              {genderOptions.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                            {student.festivalCategoryManual && (
                              <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 block mt-0.5">
                                സദർ മാനുവലായി സെറ്റ് ചെയ്തു
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* ================================================================ */}
      {/* SECTION 2: TEAM & FLAG COLOR STUDIO                              */}
      {/* ================================================================ */}
      {(section === "all" || section === "teams") && (
      <div className={embedded ? "space-y-4" : `p-4 sm:p-5 rounded-2xl border space-y-4 ${cardBg}`}>
        <div className="min-w-0">
          <h3 className="text-base font-extrabold flex items-center gap-2">
            <Flag className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>ടീം & ഫ്ലാഗ് കളർ സ്റ്റുഡിയോ</span>
          </h3>
          <p className={`text-xs mt-1 ${mutedText}`}>
            തുടക്കത്തിൽ ടീം A, B, C എന്ന് നൽകാം. പിന്നീട് എപ്പോൾ പേരോ ഫ്ലാഗ് നിറമോ മാറ്റിയാലും ആ ടീമിലെ എല്ലാ കുട്ടികളിലും തനിയെ അപ്‌ഡേറ്റ് ആകും.
          </p>
        </div>

        {/* QUESTION 3: SHARED vs SEPARATE BOYS/GIRLS TEAM NAMES */}
        <div className={`p-3.5 rounded-xl border space-y-2.5 ${subCardBg}`}>
          <p className="text-xs font-extrabold flex items-center gap-1.5">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-600 text-white text-[10px] font-black shrink-0">
              3
            </span>
            <span>ആൺകുട്ടികൾക്കും പെൺകുട്ടികൾക്കും ഒരേ ടീം പേരുകളാണോ, അതോ വെവ്വേറെ ടീം പേരുകൾ വേണോ?</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={readOnly}
              onClick={() => handleSeparateGenderTeamsToggle(false)}
              className={`text-left p-3 rounded-xl border transition ${
                readOnly ? "opacity-75 cursor-not-allowed" : "cursor-pointer"
              } ${
                !spiritConfig.separateGenderTeams
                  ? "bg-emerald-50 border-emerald-500 text-emerald-950 ring-1 ring-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100"
                  : isDark
                  ? "bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-200"
                  : "bg-white border-slate-200 hover:border-slate-300 text-slate-800"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">
                  പൊതുവായ ടീം പേരുകൾ (ആൺ/പെൺ ഒരേ ടീം)
                </span>
                {!spiritConfig.separateGenderTeams && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
              </div>
              <p className={`text-[11px] mt-1 ${mutedText}`}>
                ഉദാ: ടീം A, ടീം B, ടീം C — എല്ലാവർക്കും ഒരേ ടീം ലിസ്റ്റ്.
              </p>
            </button>

            <button
              type="button"
              disabled={readOnly}
              onClick={() => handleSeparateGenderTeamsToggle(true)}
              className={`text-left p-3 rounded-xl border transition ${
                readOnly ? "opacity-75 cursor-not-allowed" : "cursor-pointer"
              } ${
                spiritConfig.separateGenderTeams
                  ? "bg-emerald-50 border-emerald-500 text-emerald-950 ring-1 ring-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100"
                  : isDark
                  ? "bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-200"
                  : "bg-white border-slate-200 hover:border-slate-300 text-slate-800"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">
                  ആൺകുട്ടികൾക്കും പെൺകുട്ടികൾക്കും വെവ്വേറെ ടീം പേരുകൾ
                </span>
                {spiritConfig.separateGenderTeams && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
              </div>
              <p className={`text-[11px] mt-1 ${mutedText}`}>
                ആൺകുട്ടികളുടെ ടീമിനും പെൺകുട്ടികളുടെ ടീമിനും വെവ്വേറെ പേരുകളും ഫ്ലാഗ് നിറങ്ങളും.
              </p>
            </button>
          </div>
        </div>

        {/* Team Gender Tabs (when separate) + Team Count */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {spiritConfig.separateGenderTeams ? (
            <div
              className={`inline-flex p-1 rounded-xl border ${
                isDark ? "bg-slate-950 border-slate-800" : "bg-slate-100 border-slate-200"
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveTeamGenderTab("male")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                  activeTeamGenderTab === "male"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : isDark
                    ? "text-slate-300"
                    : "text-slate-700"
                }`}
              >
                👦 ആൺകുട്ടികളുടെ ടീമുകൾ ({getTeamsByScope(teams, "male").length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTeamGenderTab("female")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                  activeTeamGenderTab === "female"
                    ? "bg-rose-600 text-white shadow-2xs"
                    : isDark
                    ? "text-slate-300"
                    : "text-slate-700"
                }`}
              >
                👧 പെൺകുട്ടികളുടെ ടീമുകൾ ({getTeamsByScope(teams, "female").length})
              </button>
            </div>
          ) : (
            <span className={`text-xs font-bold ${mutedText}`}>
              നിലവിലുള്ള ടീമുകൾ ({visibleTeams.length})
            </span>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <label className="text-xs font-bold">എത്ര ടീം വേണം?</label>
            <select
              value={visibleTeams.length}
              disabled={readOnly}
              onChange={(e) => handleTeamCountChange(Number(e.target.value))}
              className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-extrabold outline-none focus:border-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n} ടീമുകൾ
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleTeams.map((team) => {
            const memberCount = students.filter((st) => {
              if (st.houseTeamId && st.houseTeamId === team.id) return true;
              const genderOk =
                !team.genderScope ||
                team.genderScope === "all" ||
                (team.genderScope === "female"
                  ? st.gender === "Female"
                  : st.gender !== "Female");
              return (
                genderOk &&
                (st.houseTeam || "").trim().toLowerCase() ===
                  team.name.trim().toLowerCase()
              );
            }).length;

            const teamNameVal =
              draftTeamNames[team.id] !== undefined
                ? draftTeamNames[team.id]
                : team.name;

            return (
              <div
                key={team.id}
                className={`p-3.5 rounded-xl border space-y-3 ${subCardBg}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center text-white text-xs font-black shadow-2xs"
                      style={{ backgroundColor: team.flagColor }}
                    >
                      {team.shortCode}
                    </span>
                    <input
                      type="text"
                      value={teamNameVal}
                      disabled={readOnly}
                      onChange={(e) =>
                        setDraftTeamNames((prev) => ({
                          ...prev,
                          [team.id]: e.target.value,
                        }))
                      }
                      onBlur={() => commitTeamNameDraft(team)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.currentTarget.blur();
                        }
                      }}
                      className="w-full min-w-0 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold outline-none focus:border-emerald-500 disabled:opacity-75 disabled:cursor-not-allowed"
                      placeholder="ടീമിന്റെ പേര്"
                    />
                  </div>
                  <span className="text-[11px] font-mono font-bold text-slate-500 shrink-0 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    {memberCount}
                  </span>
                </div>

                {/* Flag Color Picker */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {TEAM_FLAG_PALETTE.map((c) => {
                    const selected =
                      team.flagColor.toLowerCase() === c.hex.toLowerCase();
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        disabled={readOnly}
                        onClick={() => handleTeamColorChange(team, c.hex)}
                        title={c.nameMl}
                        className={`w-6 h-6 rounded-full border-2 transition ${
                          readOnly ? "cursor-not-allowed opacity-75" : "cursor-pointer"
                        } ${
                          selected
                            ? "border-slate-900 dark:border-white scale-110"
                            : "border-transparent hover:scale-105"
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    );
                  })}
                  <input
                    type="color"
                    value={team.flagColor}
                    disabled={readOnly}
                    onChange={(e) => handleTeamColorChange(team, e.target.value)}
                    title="ഇഷ്ടമുള്ള നിറം തിരഞ്ഞെടുക്കുക"
                    className="w-6 h-6 rounded cursor-pointer border border-slate-300 bg-transparent p-0 disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* ================================================================ */}
        {/* SECTION 3: OPTIONAL TEAM SPIRIT SCOREBOARD TOGGLES               */}
        {/* ================================================================ */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div>
            <h4 className="text-xs font-extrabold flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
              <span>ടീം സ്പിരിറ്റ് സ്കോർബോർഡ് (പരീക്ഷാ റിസൾട്ട് & തർബിയ്യത്ത്)</span>
            </h4>
            <p className={`text-[11px] mt-0.5 ${mutedText}`}>
              മീലാദ് പ്രോഗ്രാമിന് പുറമെ പരീക്ഷാ റിസൾട്ടും തർബിയ്യത്ത് സ്കോറും ടീം സ്പിരിറ്റോടെ കാണാൻ നിങ്ങളുടെ മദ്റസ ആഗ്രഹിക്കുന്നുണ്ടോ? ആവശ്യമുള്ളവ മാത്രം ഓൺ ചെയ്യുക.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Toggle 1: Exam Results */}
            <div className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${subCardBg}`}>
              <div className="min-w-0">
                <p className="text-xs font-extrabold flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>പരീക്ഷാ റിസൾട്ടിൽ ടീം സ്കോർബോർഡ് കാണിക്കണോ?</span>
                </p>
                <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                  ഓരോ ടീമിന്റെയും ശരാശരി മാർക്ക് %, വിജയശതമാനം എന്നിവ റിസൾട്ട് സ്യൂട്ടിൽ കാണിക്കും.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={spiritConfig.enableInResults}
                disabled={readOnly}
                onClick={() => handleSpiritToggle("enableInResults")}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                  readOnly ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
                } ${
                  spiritConfig.enableInResults ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-700"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    spiritConfig.enableInResults ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            {/* Toggle 2: Tarbiyah */}
            <div className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${subCardBg}`}>
              <div className="min-w-0">
                <p className="text-xs font-extrabold flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>തർബിയ്യത്ത് സ്കോറിൽ ടീം സ്കോർബോർഡ് കാണിക്കണോ?</span>
                </p>
                <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                  തർബിയ്യത്ത് റാങ്കിംഗിൽ ഓരോ ടീമിന്റെയും ആകെ പോയിന്റും ലീഡർബോർഡും കാണിക്കും.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={spiritConfig.enableInTarbiyah}
                disabled={readOnly}
                onClick={() => handleSpiritToggle("enableInTarbiyah")}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                  readOnly ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
                } ${
                  spiritConfig.enableInTarbiyah ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-700"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    spiritConfig.enableInTarbiyah ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* UNIFIED IN-APP CONFIRMATION DIALOG FOR EVERY CHANGE */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs"
          onClick={() => {
            pendingConfirm.onCancel?.();
            setPendingConfirm(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-3xl border p-5 sm:p-6 space-y-4 shadow-2xl ${
              isDark
                ? "bg-slate-900 border-slate-800 text-white"
                : "bg-white border-slate-200 text-slate-900"
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  pendingConfirm.tone === "rose"
                    ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                    : pendingConfirm.tone === "amber"
                    ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                    : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                }`}
              >
                {pendingConfirm.tone === "rose" ? (
                  <Trash2 className="w-5 h-5" />
                ) : pendingConfirm.tone === "amber" ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <h4 className="font-extrabold text-sm leading-snug">
                  {pendingConfirm.title}
                </h4>
                <p className={`text-xs mt-1 leading-relaxed ${mutedText}`}>
                  {pendingConfirm.description}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  pendingConfirm.onCancel?.();
                  setPendingConfirm(null);
                }}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                റദ്ദാക്കുക
              </button>
              <button
                type="button"
                onClick={() => {
                  const act = pendingConfirm.onConfirm;
                  setPendingConfirm(null);
                  act();
                }}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-bold text-white cursor-pointer ${
                  pendingConfirm.tone === "rose"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : pendingConfirm.tone === "amber"
                    ? "bg-amber-600 hover:bg-amber-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {pendingConfirm.confirmLabel || "സ്ഥിരീകരിക്കുക"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

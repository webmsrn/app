import React, { useState, useEffect } from "react";
import {
  X,
  FileSpreadsheet,
  CheckCircle2,
  Plus,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  AlertTriangle,
  ShieldCheck,
  UploadCloud,
  DownloadCloud,
  Link2,
  LogOut,
  ChevronDown,
} from "lucide-react";
import type { User } from "firebase/auth";
import {
  googleSignInForSheets,
  googleLogout,
  getSheetsAccessToken,
} from "../services/googleAuth";
import {
  GoogleSheetsConnectionConfig,
  extractSpreadsheetId,
  createSeaManagerGoogleSheet,
  verifyAndEnsureSheetTabs,
  generateAppsScriptBridgeCode,
  loadSheetsConfig,
  saveSheetsConfig,
} from "../services/googleSheetsDb";
import ConfirmModal from "./ConfirmModal";
import { copyTextToClipboard } from "../utils/whatsappReminder";

interface GoogleSheetsConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  hasAccessToken: boolean;
  madrasaName: string;
  onTokenAcquired: (user: User, token: string) => void;
  onSignedOut: () => void;
  onSheetConnected: (cfg: GoogleSheetsConnectionConfig) => void;
  onPushAllToSheet: (spreadsheetId: string, token: string) => Promise<void>;
  onPullAllFromSheet: (spreadsheetId: string, token?: string | null) => Promise<void>;
  isDark?: boolean;
  lang?: "ml" | "en";
}

export default function GoogleSheetsConfigModal({
  isOpen,
  onClose,
  currentUser,
  hasAccessToken,
  madrasaName,
  onTokenAcquired,
  onSignedOut,
  onSheetConnected,
  onPushAllToSheet,
  onPullAllFromSheet,
  isDark = false,
  lang = "ml",
}: GoogleSheetsConfigModalProps) {
  const [sheetInput, setSheetInput] = useState("");
  const [bridgeInput, setBridgeInput] = useState("");
  const [config, setConfig] = useState<GoogleSheetsConnectionConfig | null>(() => loadSheetsConfig());
  const [isBusy, setIsBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [showBridgeGuide, setShowBridgeGuide] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    variant: "primary" | "warning" | "danger";
    action: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      const latest = loadSheetsConfig();
      setConfig(latest);
      setSheetInput(latest?.spreadsheetId || "");
      setBridgeInput(latest?.bridgeUrl || "");
      setStatusMsg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isMl = lang !== "en";

  const handleGoogleSignIn = async () => {
    setIsBusy(true);
    setStatusMsg(null);
    try {
      const res = await googleSignInForSheets();
      onTokenAcquired(res.user, res.accessToken);
      setStatusMsg({
        type: "ok",
        text: isMl
          ? `Google അക്കൗണ്ട് (${res.user.email || "Connected"}) വിജയകരമായി ബന്ധിപ്പിച്ചു!`
          : `Connected as ${res.user.email || "Google User"}`,
      });
    } catch (err: any) {
      setStatusMsg({
        type: "err",
        text: err?.message || (isMl ? "Google Sign-In പരാജയപ്പെട്ടു." : "Google Sign-In failed."),
      });
    } finally {
      setIsBusy(false);
    }
  };

  const ensureToken = async (): Promise<string> => {
    const existing = getSheetsAccessToken();
    if (existing) return existing;
    const res = await googleSignInForSheets();
    onTokenAcquired(res.user, res.accessToken);
    return res.accessToken;
  };

  const handleCreateNewSheet = () => {
    setPendingConfirm({
      title: isMl ? "പുതിയ Google Sheet സൃഷ്ടിക്കണോ?" : "Create New Google Sheet?",
      message: isMl
        ? `നിങ്ങളുടെ Google Drive-ൽ "${madrasaName || "Madrasa"}" എന്ന പേരിൽ SeaManager ഡാറ്റാബേസിനായി 7 ടാബുകളുള്ള ഒരു പുതിയ Google Sheet സൃഷ്ടിക്കുകയും നിലവിലെ ഡാറ്റ അതിലേക്ക് സേവ് ചെയ്യുകയും ചെയ്യും.`
        : `This will create a new Google Sheet in your Google Drive with SeaManager database tabs and save your current workspace data to it.`,
      confirmLabel: isMl ? "സൃഷ്ടിച്ച് സേവ് ചെയ്യുക" : "Create & Save",
      variant: "primary",
      action: async () => {
        setIsBusy(true);
        setStatusMsg(null);
        try {
          const token = await ensureToken();
          const created = await createSeaManagerGoogleSheet(madrasaName, token);
          const nextCfg: GoogleSheetsConnectionConfig = {
            spreadsheetId: created.spreadsheetId,
            spreadsheetTitle: created.title,
            bridgeUrl: bridgeInput.trim() || undefined,
            lastSyncedAt: new Date().toISOString(),
            connectedEmail: currentUser?.email || undefined,
          };
          saveSheetsConfig(nextCfg);
          setConfig(nextCfg);
          setSheetInput(created.spreadsheetId);
          onSheetConnected(nextCfg);
          await onPushAllToSheet(created.spreadsheetId, token);
          setStatusMsg({
            type: "ok",
            text: isMl
              ? `പുതിയ ഷീറ്റ് "${created.title}" സൃഷ്ടിച്ച് ഡാറ്റ സേവ് ചെയ്തു!`
              : `Created "${created.title}" and synced data!`,
          });
        } catch (err: any) {
          setStatusMsg({
            type: "err",
            text: err?.message || "Sheet creation failed.",
          });
        } finally {
          setIsBusy(false);
        }
      },
    });
  };

  const handleConnectExistingSheet = () => {
    const id = extractSpreadsheetId(sheetInput);
    if (!id || id.length < 15) {
      setStatusMsg({
        type: "err",
        text: isMl
          ? "സാധുവായ Google Sheet URL അല്ലെങ്കിൽ Spreadsheet ID നൽകുക."
          : "Please enter a valid Google Sheet URL or ID.",
      });
      return;
    }

    setPendingConfirm({
      title: isMl ? "ഈ Google Sheet ബന്ധിപ്പിക്കണോ?" : "Connect This Google Sheet?",
      message: isMl
        ? `Sheet ID (${id}) പരിശോധിക്കുകയും ആവശ്യമായ SeaManager ടാബുകൾ (Meta_Profile, Students, Usthads, Tarbiyah_Cycles, Tarbiyah_Questions, Tarbiyah_Records, Patches_And_Requests) ഇല്ലെങ്കിൽ സൃഷ്ടിക്കുകയും ചെയ്യും. നിലവിലുള്ള ഡാറ്റ നഷ്ടപ്പെടില്ല.`
        : `This will verify Sheet ID (${id}) and initialize any missing SeaManager database tabs without overwriting existing data.`,
      confirmLabel: isMl ? "ബന്ധിപ്പിക്കുക" : "Connect Sheet",
      variant: "primary",
      action: async () => {
        setIsBusy(true);
        setStatusMsg(null);
        try {
          const token = await ensureToken();
          const info = await verifyAndEnsureSheetTabs(id, token);
          const nextCfg: GoogleSheetsConnectionConfig = {
            spreadsheetId: id,
            spreadsheetTitle: info.title,
            bridgeUrl: bridgeInput.trim() || config?.bridgeUrl || undefined,
            connectedEmail: currentUser?.email || undefined,
          };
          saveSheetsConfig(nextCfg);
          setConfig(nextCfg);
          onSheetConnected(nextCfg);
          await onPullAllFromSheet(id, token);
          setStatusMsg({
            type: "ok",
            text: isMl
              ? `"${info.title}" ഷീറ്റ് വിജയകരമായി ബന്ധിപ്പിച്ച് ഡാറ്റ ലോഡ് ചെയ്തു!`
              : `Connected "${info.title}" and loaded data!`,
          });
        } catch (err: any) {
          setStatusMsg({
            type: "err",
            text: err?.message || "Failed to connect Google Sheet.",
          });
        } finally {
          setIsBusy(false);
        }
      },
    });
  };

  const handlePushNow = () => {
    if (!config?.spreadsheetId) return;
    setPendingConfirm({
      title: isMl ? "Google Sheet അപ്‌ഡേറ്റ് ചെയ്യണോ?" : "Sync All Data to Google Sheet?",
      message: isMl
        ? `നിലവിലെ മദ്റസ പ്രൊഫൈൽ, വിദ്യാർത്ഥികൾ, ഉസ്താദുമാർ, തർബിയ്യത്ത് ടേമുകൾ & സ്കോറുകൾ എന്നിവ "${config.spreadsheetTitle || config.spreadsheetId}" എന്ന Google Sheet-ലേക്ക് സേവ് ചെയ്യും.`
        : `This will update your connected Google Sheet (${config.spreadsheetTitle || config.spreadsheetId}) with all current workspace records.`,
      confirmLabel: isMl ? "ഷീറ്റിലേക്ക് സേവ് ചെയ്യുക" : "Sync to Sheet",
      variant: "warning",
      action: async () => {
        setIsBusy(true);
        setStatusMsg(null);
        try {
          const token = await ensureToken();
          await onPushAllToSheet(config.spreadsheetId, token);
          const updated = loadSheetsConfig();
          setConfig(updated);
          setStatusMsg({
            type: "ok",
            text: isMl ? "എല്ലാ വിവരങ്ങളും Google Sheet-ലേക്ക് സേവ് ചെയ്തു!" : "All data synced to Google Sheet!",
          });
        } catch (err: any) {
          setStatusMsg({ type: "err", text: err?.message || "Sync failed." });
        } finally {
          setIsBusy(false);
        }
      },
    });
  };

  const handlePullNow = async () => {
    if (!config?.spreadsheetId) return;
    setIsBusy(true);
    setStatusMsg(null);
    try {
      const token = getSheetsAccessToken();
      await onPullAllFromSheet(config.spreadsheetId, token);
      setStatusMsg({
        type: "ok",
        text: isMl ? "Google Sheet-ൽ നിന്നുള്ള പുതിയ ഡാറ്റ ലോഡ് ചെയ്തു!" : "Pulled latest data from Google Sheet!",
      });
    } catch (err: any) {
      setStatusMsg({ type: "err", text: err?.message || "Pull failed." });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveBridgeUrl = () => {
    if (!config?.spreadsheetId) return;
    const trimmed = bridgeInput.trim();
    const nextCfg: GoogleSheetsConnectionConfig = {
      ...config,
      bridgeUrl: trimmed || undefined,
    };
    saveSheetsConfig(nextCfg);
    setConfig(nextCfg);
    onSheetConnected(nextCfg);
    setStatusMsg({
      type: "ok",
      text: isMl
        ? "Apps Script Bridge URL സേവ് ചെയ്തു. ഇനി ഉസ്താദ്/പാരന്റ് പോർട്ടലുകളിൽ മൾട്ടി-ഡിവൈസ് സിങ്ക് ലഭ്യമാകും."
        : "Apps Script Bridge URL saved!",
    });
  };

  const handleCopyBridgeCode = async () => {
    const ok = await copyTextToClipboard(generateAppsScriptBridgeCode(config?.spreadsheetId));
    if (ok) {
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2200);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div
        className={`w-full max-w-2xl rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh] ${
          isDark ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
            isDark ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-emerald-50/60"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold truncate">
                {isMl ? "Google Sheets ഡാറ്റാബേസ്" : "Google Sheets Database"}
              </h2>
              <p className={`text-xs truncate ${isDark ? "text-slate-400" : "text-slate-600"}`}>
                {isMl
                  ? "സദർ ഉസ്താദിന്റെ സ്വന്തം Google Sheet-ൽ എല്ലാ ഡാറ്റയും സുരക്ഷിതമായി സൂക്ഷിക്കുക"
                  : "Store all Central Hub & Tharbiyath data in your own Google Sheet"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer transition ${
              isDark ? "hover:bg-slate-800 text-slate-300" : "hover:bg-slate-200/70 text-slate-600"
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Step 1: Google Sign-In */}
          <div
            className={`p-4 rounded-2xl border ${
              isDark ? "bg-slate-800/50 border-slate-700" : "bg-slate-50 border-slate-200"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  {isMl ? "ഘട്ടം 01 · Google അക്കൗണ്ട് അനുമതി" : "Step 01 · Google Account"}
                </p>
                <p className={`text-xs mt-1 ${isDark ? "text-slate-300" : "text-slate-600"}`}>
                  {currentUser && hasAccessToken
                    ? isMl
                      ? `ബന്ധിപ്പിച്ചു: ${currentUser.email || currentUser.displayName}`
                      : `Authorized: ${currentUser.email || currentUser.displayName}`
                    : currentUser
                    ? isMl
                      ? `${currentUser.email} — Google Sheets ആക്സസ് പുതുക്കാൻ സൈൻ ഇൻ ചെയ്യുക`
                      : `${currentUser.email} — Re-authorize Google Sheets access`
                    : isMl
                    ? "Google Sheet സൃഷ്ടിക്കാനും എഡിറ്റ് ചെയ്യാനും സദർ ഉസ്താദ് Google അക്കൗണ്ടിൽ ലോഗിൻ ചെയ്യുക."
                    : "Sign in with Google to create or connect your Google Sheet."}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {(!currentUser || !hasAccessToken) ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleGoogleSignIn}
                    className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 font-bold text-xs shadow-2xs cursor-pointer transition disabled:opacity-60"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48">
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                    <span>Sign in with Google</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isMl ? "സജീവം" : "Active"}</span>
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await googleLogout();
                        onSignedOut();
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{isMl ? "ലോഗൗട്ട്" : "Sign out"}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Step 2: Connect Existing or Create New Google Sheet */}
          <div
            className={`p-4 rounded-2xl border space-y-3.5 ${
              isDark ? "bg-slate-800/30 border-slate-700" : "bg-white border-slate-200"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {isMl ? "ഘട്ടം 02 · Google Sheet തിരഞ്ഞെടുക്കുക" : "Step 02 · Select or Create Sheet"}
              </p>
              {config?.spreadsheetId && (
                <a
                  href={`https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  <span>{isMl ? "ഷീറ്റ് തുറക്കുക" : "Open Sheet"}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={sheetInput}
                onChange={(e) => setSheetInput(e.target.value)}
                placeholder={
                  isMl
                    ? "Google Sheet URL അല്ലെങ്കിൽ Spreadsheet ID ഇവിടെ പേസ്റ്റ് ചെയ്യുക..."
                    : "Paste Google Sheet URL or Spreadsheet ID..."
                }
                className={`flex-1 px-3.5 py-2.5 rounded-xl border text-xs font-medium outline-none focus:ring-2 focus:ring-emerald-500 ${
                  isDark
                    ? "bg-slate-900 border-slate-700 text-white"
                    : "bg-slate-50 border-slate-300 text-slate-900"
                }`}
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={handleConnectExistingSheet}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer transition whitespace-nowrap disabled:opacity-50"
              >
                {isMl ? "ഈ ഷീറ്റ് ബന്ധിപ്പിക്കുക" : "Connect Sheet"}
              </button>
            </div>

            <div className="flex items-center gap-3">
              <div className="h-px bg-slate-200 dark:bg-slate-700 flex-1" />
              <span className="text-[11px] font-bold text-slate-400">
                {isMl ? "അല്ലെങ്കിൽ" : "OR"}
              </span>
              <div className="h-px bg-slate-200 dark:bg-slate-700 flex-1" />
            </div>

            <button
              type="button"
              disabled={isBusy}
              onClick={handleCreateNewSheet}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>
                {isMl
                  ? "പുതിയ SeaManager Google Sheet ഓട്ടോമാറ്റിക്കായി സൃഷ്ടിക്കുക"
                  : "Auto-Create New SeaManager Google Sheet"}
              </span>
            </button>

            {config?.spreadsheetId && (
              <div
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                  isDark
                    ? "bg-emerald-950/30 border-emerald-800/60"
                    : "bg-emerald-50 border-emerald-200"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300 truncate">
                    {config.spreadsheetTitle || "Connected Google Sheet"}
                  </p>
                  <p className="text-[11px] font-mono text-emerald-700/80 dark:text-emerald-400/80 truncate">
                    ID: {config.spreadsheetId}
                    {config.lastSyncedAt
                      ? ` · Synced: ${new Date(config.lastSyncedAt).toLocaleTimeString()}`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handlePullNow}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-emerald-100/60"
                  >
                    <DownloadCloud className="w-3.5 h-3.5" />
                    <span>{isMl ? "ഷീറ്റിൽ നിന്ന് എടുക്കുക" : "Pull"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handlePushNow}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>{isMl ? "ഷീറ്റിലേക്ക് സേവ്" : "Push"}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Step 3: Multi-device Parent & Usthadh Portal Bridge (Apps Script) */}
          <div
            className={`rounded-2xl border overflow-hidden ${
              isDark ? "bg-slate-800/30 border-slate-700" : "bg-white border-slate-200"
            }`}
          >
            <button
              type="button"
              onClick={() => setShowBridgeGuide((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Link2 className="w-4 h-4 text-sky-600 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold truncate">
                    {isMl
                      ? "മറ്റു ഫോണുകളിലെ ഉസ്താദ് / പാരന്റ് പോർട്ടൽ ബ്രിഡ്ജ് (Optional Apps Script)"
                      : "Multi-Device Parent & Usthadh Portal Bridge (Optional Apps Script)"}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {config?.bridgeUrl
                      ? isMl
                        ? "ബ്രിഡ്ജ് URL സജ്ജമാണ് — മറ്റു ഫോണുകളിൽ നിന്നും ഷീറ്റിലേക്ക് നേരിട്ട് സേവ് ചെയ്യാം"
                        : "Bridge URL configured for remote portal sync"
                      : isMl
                      ? "രക്ഷിതാക്കളുടെയും ഉസ്താദുമാരുടെയും ഫോണുകളിൽ നിന്ന് Google ലോഗിൻ ഇല്ലാതെ ഷീറ്റിലേക്ക് എഴുതാൻ"
                      : "Enable remote Parent & Usthadh devices to read/write without Google Sign-In"}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  showBridgeGuide ? "rotate-180" : ""
                }`}
              />
            </button>

            {showBridgeGuide && (
              <div className="px-4 pb-4 pt-2 border-t border-slate-200 dark:border-slate-700 space-y-3">
                <ol className="text-xs space-y-1.5 text-slate-600 dark:text-slate-300 list-decimal pl-4">
                  <li>
                    {isMl
                      ? "നിങ്ങളുടെ Google Sheet തുറന്ന് Extensions → Apps Script ക്ലിക്ക് ചെയ്യുക."
                      : "Open your Google Sheet and click Extensions → Apps Script."}
                  </li>
                  <li>
                    {isMl
                      ? "താഴെയുള്ള സ്ക്രിപ്റ്റ് കോപ്പി ചെയ്ത് അവിടെ പേസ്റ്റ് ചെയ്ത് Save ചെയ്യുക."
                      : "Copy the bridge script below, paste it into Code.gs, and save."}
                  </li>
                  <li>
                    {isMl
                      ? "Deploy → New deployment → Web app തിരഞ്ഞെടുത്ത് Who has access: 'Anyone' ആക്കി Deploy ചെയ്യുക. ലഭിക്കുന്ന URL താഴെ പേസ്റ്റ് ചെയ്യുക."
                      : "Click Deploy → New deployment → Web app, set 'Who has access' to 'Anyone', deploy, and paste the Web App URL below."}
                  </li>
                </ol>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleCopyBridgeCode}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedScript ? (isMl ? "കോപ്പി ചെയ്തു!" : "Copied!") : (isMl ? "Apps Script കോപ്പി ചെയ്യുക" : "Copy Apps Script")}</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={bridgeInput}
                    onChange={(e) => setBridgeInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className={`flex-1 px-3 py-2 rounded-xl border text-xs outline-none ${
                      isDark
                        ? "bg-slate-900 border-slate-700 text-white"
                        : "bg-slate-50 border-slate-300 text-slate-900"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleSaveBridgeUrl}
                    disabled={!config?.spreadsheetId}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {isMl ? "URL സേവ്" : "Save URL"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {statusMsg && (
            <div
              className={`p-3 rounded-xl border text-xs font-bold flex items-start gap-2 ${
                statusMsg.type === "ok"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300"
                  : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300"
              }`}
            >
              {statusMsg.type === "ok" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {isBusy && (
            <div className="flex items-center justify-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400 py-1">
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>{isMl ? "Google Sheets ആയി ബന്ധപ്പെടുന്നു..." : "Connecting to Google Sheets..."}</span>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingConfirm)}
        options={
          pendingConfirm
            ? {
                title: pendingConfirm.title,
                message: pendingConfirm.message,
                confirmText: pendingConfirm.confirmLabel,
                cancelText: isMl ? "വേണ്ട" : "Cancel",
                type: pendingConfirm.variant === "primary" ? "success" : pendingConfirm.variant,
                icon: pendingConfirm.variant === "warning" ? "warning" : "upload",
                onConfirm: () => {
                  const fn = pendingConfirm.action;
                  setPendingConfirm(null);
                  if (fn) void fn();
                },
              }
            : null
        }
        onClose={() => setPendingConfirm(null)}
        lang={lang}
      />
    </div>
  );
}

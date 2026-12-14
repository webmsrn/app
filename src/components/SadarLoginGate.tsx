import React, { useState } from "react";
import {
  Building2,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowLeft,
  Sparkles,
  LogIn,
  AlertCircle,
} from "lucide-react";
import { loginSadarViaBridge } from "../services/googleSheetsDb";
import type { SaasSadarSession } from "../services/saasMasterConfig";

interface SadarLoginGateProps {
  onSuccess: (session: SaasSadarSession) => void;
  onBackToLanding: () => void;
  onOpenDemoMode?: () => void;
}

export default function SadarLoginGate({
  onSuccess,
  onBackToLanding,
  onOpenDemoMode,
}: SadarLoginGateProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!username.trim() || !password.trim()) {
      setErrorMsg("ദയവായി യൂസർ നെയിമും പാസ്‌വേഡും നൽകുക.");
      return;
    }
    setLoading(true);
    try {
      const session = await loginSadarViaBridge(username, password);
      onSuccess(session);
    } catch (err: any) {
      setErrorMsg(err?.message || "ലോഗിൻ ചെയ്യാൻ സാധിച്ചില്ല. വീണ്ടും ശ്രമിക്കുക.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between px-4 py-6">
      <div className="max-w-md w-full mx-auto space-y-5 my-auto">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-emerald-700 text-white flex items-center justify-center mx-auto shadow-sm">
            <Building2 className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">
            സദർ ഉസ്താദ് ലോഗിൻ
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            അഡ്മിൻ നൽകിയ യൂസർ നെയിമും പാസ്‌വേഡും ഉപയോഗിച്ച് നിങ്ങളുടെ മദ്റസ
            സെൻട്രൽ ഹബിലേക്ക് പ്രവേശിക്കുക.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4"
        >
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              യൂസർ നെയിം (Username)
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="ഉദാ: sadar_darulhuda"
                disabled={loading}
                className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 text-sm font-semibold outline-none transition"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              പാസ്‌വേഡ് (Password)
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                disabled={loading}
                className="w-full min-h-[46px] pl-10 pr-11 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 text-sm font-semibold outline-none transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Show password"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-2xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition shadow-sm"
          >
            <LogIn className="w-4 h-4" />
            <span>{loading ? "പരിശോധിക്കുന്നു..." : "ലോഗിൻ ചെയ്യുക"}</span>
          </button>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onBackToLanding}
              className="min-h-[38px] px-3 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>ഹോം പേജ്</span>
            </button>

            {onOpenDemoMode && (
              <button
                type="button"
                onClick={onOpenDemoMode}
                className="min-h-[38px] px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>ഡെമോ പരീക്ഷിക്കുക</span>
              </button>
            )}
          </div>
        </form>
      </div>

      <p className="text-center text-[11px] text-slate-400 pt-4">
        SeaManager · Madrasa Central Hub &amp; Tarbiyah
      </p>
    </div>
  );
}

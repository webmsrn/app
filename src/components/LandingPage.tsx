import React from "react";
import {
  ArrowRight,
  Building2,
  Users,
  HeartHandshake,
  FileSpreadsheet,
  ShieldCheck,
  CheckCircle2,
  Smartphone,
  Sparkles,
  QrCode,
  Trophy,
  Clock,
  ChevronRight,
} from "lucide-react";

interface LandingPageProps {
  madrasaName?: string;
  studentsCount?: number;
  usthadsCount?: number;
  sheetsConnected?: boolean;
  sheetsTitle?: string;
  isGoogleSignedIn?: boolean;
  googleEmail?: string | null;
  onOpenCentralHub: () => void;
  onOpenTarbiyahManager: () => void;
  onOpenUsthadPortal: () => void;
  onOpenParentPortal: () => void;
  onOpenSheetsConfig: () => void;
  onOpenDemoMode?: () => void;
}

export default function LandingPage({
  madrasaName = "Madrasa Central Hub",
  studentsCount = 0,
  usthadsCount = 0,
  sheetsConnected = false,
  sheetsTitle = "",
  isGoogleSignedIn = false,
  googleEmail = null,
  onOpenCentralHub,
  onOpenTarbiyahManager,
  onOpenUsthadPortal,
  onOpenParentPortal,
  onOpenSheetsConfig,
  onOpenDemoMode,
}: LandingPageProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      {/* TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white font-extrabold flex items-center justify-center text-base shadow-xs shrink-0">
              M
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-extrabold text-slate-900 text-sm sm:text-base tracking-tight truncate">
                SeaManager · Central Hub & തർബിയ്യത്ത്
              </span>
              <span className="text-[10px] text-emerald-800 font-bold tracking-wide truncate">
                {madrasaName || "സമസ്ത മദ്റസ അഡ്മിനിസ്ട്രേഷൻ"}
              </span>
            </div>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-semibold text-slate-600">
            <button
              type="button"
              onClick={onOpenCentralHub}
              className="hover:text-emerald-700 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              സെൻട്രൽ ഹബ്
            </button>
            <button
              type="button"
              onClick={onOpenTarbiyahManager}
              className="hover:text-emerald-700 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              തർബിയ്യത്ത് കൺസോൾ
            </button>
            <button
              type="button"
              onClick={onOpenUsthadPortal}
              className="hover:text-emerald-700 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              ഉസ്താദ് പോർട്ടൽ
            </button>
            <button
              type="button"
              onClick={onOpenParentPortal}
              className="hover:text-emerald-700 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              പാരന്റ് പോർട്ടൽ
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSheetsConfig}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                sheetsConnected
                  ? "bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100"
                  : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
              title={sheetsTitle || googleEmail || "Google Sheets Database"}
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="hidden sm:inline">
                {sheetsConnected
                  ? sheetsTitle
                    ? sheetsTitle.slice(0, 18)
                    : "Sheet ബന്ധിപ്പിച്ചു"
                  : "Google Sheet"}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenCentralHub}
              className="min-h-[40px] px-4 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-xl text-xs transition flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
            >
              <span>വർക്ക്‌സ്‌പേസ്</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </header>

      {/* HERO SECTION */}
      <section className="relative pt-8 pb-12 sm:pt-14 sm:pb-16 border-b border-slate-200 bg-gradient-to-b from-emerald-50/60 via-white to-slate-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-4">
            <div className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-100/80 border border-emerald-200 text-emerald-900 text-[11px] font-bold">
              <span className="flex items-center gap-1">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                Google Sheets ഡാറ്റാബേസ് പിന്തുണയോടെ
              </span>
              <span className="text-emerald-400">·</span>
              <span>സദർ · ഉസ്താദ് · പാരന്റ് പോർട്ടലുകൾ</span>
            </div>

            <h1 className="text-2xl sm:text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight leading-[1.3] sm:leading-[1.2]">
              മദ്റസ സെൻട്രൽ ഹബ് &{" "}
              <span className="text-emerald-700">തർബിയ്യത്ത് നിരന്തര മൂല്യനിർണ്ണയം</span>
            </h1>

            <p className="text-xs sm:text-base text-slate-600 max-w-2xl mx-auto leading-relaxed">
              വിദ്യാർത്ഥി രജിസ്റ്റർ, ഉസ്താദ് പോർട്ടൽ, പാരന്റ് സ്വൈപ്പ് ഡെക്ക്, 30-ദിവസ തർബിയ്യത്ത്
              കലണ്ടർ, റാങ്ക് പട്ടിക, WhatsApp റിമൈൻഡറുകൾ എന്നിവയെല്ലാം നിങ്ങളുടെ സ്വന്തം Google
              Sheet-ൽ സുരക്ഷിതമായി പ്രവർത്തിക്കുന്നു.
            </p>

            {/* Quick Status Bar */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={onOpenCentralHub}
                className="min-h-[46px] px-6 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-sm transition"
              >
                <Building2 className="w-4 h-4" />
                <span>സദർ സെൻട്രൽ ഹബ് തുറക്കുക</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onOpenSheetsConfig}
                className="min-h-[46px] px-5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-extrabold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>
                  {sheetsConnected
                    ? `Google Sheet: ${sheetsTitle || "Connected"}`
                    : isGoogleSignedIn
                    ? "Google Sheet ബന്ധിപ്പിക്കുക"
                    : "Google Sheet സജ്ജമാക്കുക"}
                </span>
              </button>

              {onOpenDemoMode && (
                <button
                  type="button"
                  onClick={onOpenDemoMode}
                  className="min-h-[46px] px-4 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  <span>ഡെമോ പരീക്ഷിക്കുക</span>
                </button>
              )}
            </div>

            {(studentsCount > 0 || usthadsCount > 0) && (
              <div className="flex flex-wrap items-center justify-center gap-4 pt-2 text-xs font-bold text-slate-600 tabular-nums">
                <span>{studentsCount} വിദ്യാർത്ഥികൾ</span>
                <span className="text-slate-300">·</span>
                <span>{usthadsCount} ഉസ്താദുമാർ</span>
                <span className="text-slate-300">·</span>
                <span className={sheetsConnected ? "text-emerald-700" : "text-amber-700"}>
                  {sheetsConnected ? "Google Sheet Active" : "ലോക്കൽ മോഡ്"}
                </span>
              </div>
            )}
          </div>

          {/* 3-PILLAR ROLE GATEWAYS */}
          <div className="mt-10 sm:mt-12">
            <div className="flex items-center gap-3 mb-5">
              <div className="h-px bg-slate-200 flex-1" />
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                പ്രധാന പ്രവേശന കവാടങ്ങൾ (Role Portals)
              </span>
              <div className="h-px bg-slate-200 flex-1" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* PILLAR 1: SADAR CENTRAL HUB & TARBIYAH */}
              <div className="bg-white border-2 border-emerald-200 hover:border-emerald-500 rounded-3xl p-6 shadow-xs flex flex-col justify-between transition-all">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                      <Building2 className="w-6 h-6" />
                    </div>
                    <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-lg text-[11px] font-bold">
                      01 · സദർ കൺസോൾ
                    </span>
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      സെൻട്രൽ ഹബ് & തർബിയ്യത്ത്
                    </h2>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      മദ്റസ പ്രൊഫൈൽ, വിദ്യാർത്ഥി രജിസ്റ്റർ (Excel/CSV), ഉസ്താദുമാരുടെ PIN
                      നിയന്ത്രണം, തർബിയ്യത്ത് ടേം വിസാർഡ്, റാങ്ക് പബ്ലിഷ് എന്നിവ സദർ ഉസ്താദിന്
                      നിയന്ത്രിക്കാം.
                    </p>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-700 font-medium">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>സമസ്ത CSV / 17-കോളം Excel ഇംപോർട്ട്</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>തർബിയ്യത്ത് ടേമുകൾ, ചോദ്യങ്ങൾ, ഡെഡ്‌ലൈൻ</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Google Sheets ഓട്ടോ-ടാബ് ഡാറ്റാബേസ്</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-5 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={onOpenCentralHub}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
                  >
                    <span>സെൻട്രൽ ഹബിലേക്ക് പ്രവേശിക്കുക</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenTarbiyahManager}
                    className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
                  >
                    <HeartHandshake className="w-4 h-4" />
                    <span>നേരിട്ട് തർബിയ്യത്ത് മാനേജറിലേക്ക്</span>
                  </button>
                </div>
              </div>

              {/* PILLAR 2: CLASS USTHADH PORTAL */}
              <div className="bg-white border-2 border-sky-200 hover:border-sky-500 rounded-3xl p-6 shadow-xs flex flex-col justify-between transition-all">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700">
                      <Users className="w-6 h-6" />
                    </div>
                    <span className="px-2.5 py-1 bg-sky-100 text-sky-800 rounded-lg text-[11px] font-bold">
                      02 · ഉസ്താദ് പോർട്ടൽ
                    </span>
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      ക്ലാസ് ഉസ്താദ് മൊബൈൽ പോർട്ടൽ
                    </h2>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      6 അക്ക PIN ഉപയോഗിച്ച് ഉസ്താദുമാർക്ക് സ്വന്തം ക്ലാസ്സിലെ തർബിയ്യത്ത്
                      മൂല്യനിർണ്ണയവും വിദ്യാർത്ഥി വിവരങ്ങളും മൊബൈലിൽ കൈകാര്യം ചെയ്യാം.
                    </p>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-700 font-medium">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                      <span>ഗെയിമിഫൈഡ് സ്കോറിംഗ് & ബോണസ് പോയിന്റുകൾ</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                      <span>പാരന്റ് WhatsApp റിമൈൻഡർ & PIN അപ്രൂവൽ</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                      <span>PNG റാങ്ക് കാർഡ് & പ്രിന്റ് റിപ്പോർട്ട്</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-5">
                  <button
                    type="button"
                    onClick={onOpenUsthadPortal}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-sky-700 hover:bg-sky-600 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>ഉസ്താദ് പോർട്ടൽ തുറക്കുക</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* PILLAR 3: PARENT & STUDENT PORTAL */}
              <div className="bg-white border-2 border-indigo-200 hover:border-indigo-500 rounded-3xl p-6 shadow-xs flex flex-col justify-between transition-all">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700">
                      <HeartHandshake className="w-6 h-6" />
                    </div>
                    <span className="px-2.5 py-1 bg-indigo-100 text-indigo-800 rounded-lg text-[11px] font-bold">
                      03 · പാരന്റ് പോർട്ടൽ
                    </span>
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      പാരന്റ് & സ്റ്റുഡന്റ് പോർട്ടൽ
                    </h2>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      രക്ഷിതാക്കൾക്ക് ജനനത്തീയതി / PIN നൽകി വീട്ടിലെ ദിനചര്യകളും നമസ്കാര
                      നിലവാരവും സ്വൈപ്പ് കാർഡുകളിലൂടെ രേഖപ്പെടുത്താം.
                    </p>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-700 font-medium">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>ഫോക്കസ് സ്വൈപ്പ് ഡെക്ക് & 30-ദിവസ കലണ്ടർ</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>സഹോദരങ്ങളെ ഒറ്റ ലോഗിനിൽ മാറ്റാനുള്ള സൗകര്യം</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>പ്രസിദ്ധീകരിച്ച റാങ്കും സ്കോർ കാർഡും</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-5">
                  <button
                    type="button"
                    onClick={onOpenParentPortal}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-indigo-700 hover:bg-indigo-600 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
                  >
                    <QrCode className="w-4 h-4" />
                    <span>പാരന്റ് പോർട്ടൽ തുറക്കുക</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURE HIGHLIGHTS */}
      <section className="py-12 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <FileSpreadsheet className="w-6 h-6 text-emerald-600" />
          <h3 className="text-sm font-extrabold text-slate-900">Google Sheets 7-Tab എഞ്ചിൻ</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Meta_Profile, Students, Usthads, Tarbiyah_Cycles, Tarbiyah_Questions,
            Tarbiyah_Records, Patches_And_Requests എന്നിങ്ങനെ 7 ടാബുകളിലായി ഡാറ്റ
            ക്രമീകരിക്കുന്നു.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <Clock className="w-6 h-6 text-sky-600" />
          <h3 className="text-sm font-extrabold text-slate-900">ദൈനംദിന / ആഴ്ചതോറും / ടേം</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            തർബിയ്യത്ത് ചോദ്യങ്ങൾ Daily, Weekly, Monthly, Term അടിസ്ഥാനത്തിൽ സമയം നിശ്ചയിച്ച്
            ഓട്ടോ-ലോക്ക് ചെയ്യാനും വിട്ടുപോയ ദിവസങ്ങൾ അൺലോക്ക് ചെയ്യാനും സാധിക്കും.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <ShieldCheck className="w-6 h-6 text-indigo-600" />
          <h3 className="text-sm font-extrabold text-slate-900">പ്രൈവസി & സുരക്ഷിത ആക്സസ്</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Google OAuth ടോക്കൺ ബ്രൗസർ മെമ്മറിയിൽ മാത്രം സൂക്ഷിക്കുന്നു. സദറിന്റെ സ്ഥിരീകരണത്തിന്
            ശേഷമേ Google Sheet-ലേക്ക് മാറ്റങ്ങൾ എഴുതുകയുള്ളൂ.
          </p>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="mt-auto border-t border-slate-200 bg-white py-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-emerald-600" />
            <span className="font-extrabold text-slate-800">
              SeaManager · Central Hub & തർബിയ്യത്ത് സ്യൂട്ട്
            </span>
          </div>
          <span>Powered by Google Sheets Real Database</span>
        </div>
      </footer>
    </div>
  );
}

import React from "react";

interface PortalLoadingSkeletonProps {
  variant?: "workspace" | "hub" | "usthad" | "parent" | "tarbiyah";
  title?: string;
  subtitle?: string;
  label?: string;
  isDark?: boolean;
}

export default function PortalLoadingSkeleton({
  variant = "workspace",
  title = "വിവരങ്ങൾ ലോഡ് ചെയ്യുന്നു...",
  subtitle = "ദയവായി ഒരു നിമിഷം കാത്തിരിക്കുക",
  label,
}: PortalLoadingSkeletonProps) {
  const displayTitle = label || title;
  return (
    <div
      className="min-h-[60vh] w-full max-w-5xl mx-auto px-4 py-6 sm:py-10 space-y-5 animate-in fade-in duration-200"
      role="status"
      aria-live="polite"
      aria-label={title}
    >
      {/* Top Hero / Header Skeleton */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-11 h-11 rounded-2xl bg-emerald-100/80 border border-emerald-200/70 flex items-center justify-center shrink-0">
              <div className="w-5 h-5 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin motion-reduce:animate-none" />
            </div>
            <div className="min-w-0 space-y-1.5 flex-1">
              <p className="text-sm sm:text-base font-extrabold text-slate-800 truncate">{title}</p>
              <p className="text-xs text-slate-500 truncate">{subtitle}</p>
            </div>
          </div>
          <div className="hidden sm:block h-9 w-28 rounded-xl bg-slate-200/75 animate-pulse motion-reduce:animate-none shrink-0" />
        </div>

        {/* Stat Strip Skeleton */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 space-y-2 animate-pulse motion-reduce:animate-none"
            >
              <div className="h-3 w-16 rounded-md bg-slate-200/80" />
              <div className="h-6 w-12 rounded-lg bg-slate-300/70" />
            </div>
          ))}
        </div>
      </div>

      {/* Main Content Cards Skeleton */}
      {variant === "parent" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3 animate-pulse motion-reduce:animate-none">
            <div className="h-4 w-40 rounded-lg bg-slate-200" />
            <div className="h-11 w-full rounded-xl bg-slate-100" />
            <div className="h-11 w-full rounded-xl bg-slate-100" />
            <div className="h-12 w-full rounded-2xl bg-emerald-200/60" />
          </div>
          <div className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3 animate-pulse motion-reduce:animate-none">
            <div className="h-4 w-32 rounded-lg bg-slate-200" />
            <div className="grid grid-cols-2 gap-3">
              <div className="h-20 rounded-2xl bg-slate-100" />
              <div className="h-20 rounded-2xl bg-slate-100" />
            </div>
            <div className="h-20 rounded-2xl bg-slate-100" />
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3.5 animate-pulse motion-reduce:animate-none">
          <div className="flex items-center justify-between">
            <div className="h-4 w-44 rounded-lg bg-slate-200" />
            <div className="h-8 w-24 rounded-xl bg-slate-100" />
          </div>
          {[0, 1, 2, 3].map((row) => (
            <div
              key={row}
              className="flex items-center justify-between gap-3 py-2.5 border-b border-slate-100 last:border-b-0"
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-200/80 shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-40 max-w-full rounded-md bg-slate-200" />
                  <div className="h-2.5 w-24 rounded-md bg-slate-100" />
                </div>
              </div>
              <div className="h-8 w-20 rounded-xl bg-slate-200/70 shrink-0" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function InlineLoginSpinner({ label = "പരിശോധിക്കുന്നു...", className = "w-4 h-4" }: { label?: string; className?: string }) {
  return (
    <span className="inline-flex items-center justify-center gap-2">
      <span
        className={`${className} rounded-full border-2 border-current border-t-transparent animate-spin motion-reduce:animate-none shrink-0`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}

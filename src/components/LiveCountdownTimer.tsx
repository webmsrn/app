import React, { useCallback, useEffect, useState } from "react";
import { Clock, RefreshCw } from "lucide-react";
import { formatDeadlineDisplayMl, getRemainingCountdownParts } from "../utils/deadlineTime";

interface LiveCountdownTimerProps {
  target?: string | null;
  targetTime?: string | null;
  label?: string;
  expiredLabel?: string;
  refreshLabel?: string;
  variant?: "compact" | "cards";
  tone?: "emerald" | "teal" | "indigo" | "amber";
  showFormattedTarget?: boolean;
  onExpire?: () => void;
  onRefresh?: () => void | Promise<void>;
  refreshNonce?: number;
  className?: string;
}

export default function LiveCountdownTimer({
  target,
  targetTime,
  label,
  expiredLabel = "സമയം അവസാനിച്ചു",
  refreshLabel = "റീഫ്രഷ് ചെയ്യുക",
  variant = "compact",
  tone = "teal",
  showFormattedTarget = false,
  onExpire,
  onRefresh,
  refreshNonce,
  className = "",
}: LiveCountdownTimerProps) {
  const effectiveTarget = target ?? targetTime ?? null;
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const parts = getRemainingCountdownParts(effectiveTarget, nowMs);

  useEffect(() => {
    if (!effectiveTarget) return;
    setNowMs(Date.now());
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [effectiveTarget, refreshNonce]);

  useEffect(() => {
    if (parts?.expired && onExpire) {
      onExpire();
    }
  }, [parts?.expired, onExpire]);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setNowMs(Date.now());
    try {
      if (onRefresh) {
        await Promise.resolve(onRefresh());
      } else {
        window.dispatchEvent(new CustomEvent("madrasa_hub_sync", { detail: { source: "countdown_refresh" } }));
      }
    } finally {
      setTimeout(() => {
        setIsRefreshing(false);
        setNowMs(Date.now());
      }, 350);
    }
  }, [isRefreshing, onRefresh]);

  if (!parts) return null;

  const isCritical = !parts.expired && parts.totalMs <= 2 * 60 * 60 * 1000;
  const isUrgent = !parts.expired && !isCritical && parts.totalMs <= 24 * 60 * 60 * 1000;

  if (parts.expired) {
    if (variant === "cards") {
      return (
        <div
          className={`rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 space-y-2.5 text-amber-950 ${className}`}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
            <span className="inline-flex items-center gap-1.5 text-amber-900">
              <Clock className="w-4 h-4 shrink-0 text-amber-700" />
              <span>{expiredLabel}</span>
            </span>
            {showFormattedTarget && effectiveTarget && (
              <span className="font-mono text-[10px] opacity-80 tabular-nums">
                {formatDeadlineDisplayMl(effectiveTarget)}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="w-full min-h-[42px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-75 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer shadow-xs whitespace-nowrap"
            title="ലോഗിൻ നഷ്ടപ്പെടാതെ പുതിയ വിവരങ്ങൾ അപ്ഡേറ്റ് ചെയ്യുക"
          >
            <RefreshCw className={`w-4 h-4 shrink-0 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>{isRefreshing ? "അപ്ഡേറ്റ് ചെയ്യുന്നു..." : refreshLabel}</span>
          </button>
        </div>
      );
    }

    return (
      <div
        className={`inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-[11px] font-bold ${className}`}
      >
        <Clock className="w-3.5 h-3.5 shrink-0 text-amber-700" />
        <span>{expiredLabel}</span>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 min-h-[30px] px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-75 text-white text-[11px] font-extrabold transition shadow-xs cursor-pointer whitespace-nowrap"
          title="ലോഗിൻ നഷ്ടപ്പെടാതെ പുതിയ വിവരങ്ങൾ അപ്ഡേറ്റ് ചെയ്യുക"
        >
          <RefreshCw className={`w-3 h-3 shrink-0 ${isRefreshing ? "animate-spin" : ""}`} />
          <span>{isRefreshing ? "അപ്ഡേറ്റ്..." : refreshLabel}</span>
        </button>
      </div>
    );
  }

  const toneStyles = isCritical
    ? {
        wrap: "bg-rose-50 border-rose-200 text-rose-950",
        box: "bg-white border-rose-200 text-rose-700",
        accent: "text-rose-700",
      }
    : isUrgent
    ? {
        wrap: "bg-amber-50 border-amber-200 text-amber-950",
        box: "bg-white border-amber-200 text-amber-700",
        accent: "text-amber-700",
      }
    : tone === "emerald"
    ? {
        wrap: "bg-emerald-50/90 border-emerald-200 text-emerald-950",
        box: "bg-white border-emerald-200 text-emerald-700",
        accent: "text-emerald-700",
      }
    : tone === "indigo"
    ? {
        wrap: "bg-indigo-50/90 border-indigo-200 text-indigo-950",
        box: "bg-white border-indigo-200 text-indigo-700",
        accent: "text-indigo-700",
      }
    : tone === "amber"
    ? {
        wrap: "bg-amber-50/90 border-amber-200 text-amber-950",
        box: "bg-white border-amber-200 text-amber-700",
        accent: "text-amber-700",
      }
    : {
        wrap: "bg-teal-50/90 border-teal-200 text-teal-950",
        box: "bg-white border-teal-200 text-teal-700",
        accent: "text-teal-700",
      };

  const dd = String(parts.days).padStart(2, "0");
  const hh = String(parts.hours).padStart(2, "0");
  const mm = String(parts.minutes).padStart(2, "0");
  const ss = String(parts.seconds).padStart(2, "0");

  if (variant === "cards") {
    return (
      <div className={`rounded-2xl border p-3 space-y-2 ${toneStyles.wrap} ${className}`}>
        {(label || showFormattedTarget) && (
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-bold">
            {label && (
              <span className={`inline-flex items-center gap-1 ${toneStyles.accent}`}>
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </span>
            )}
            {showFormattedTarget && effectiveTarget && (
              <span className="font-mono text-[10px] opacity-80 tabular-nums">
                {formatDeadlineDisplayMl(effectiveTarget)}
              </span>
            )}
          </div>
        )}
        <div className="grid grid-cols-4 gap-1.5 text-center tabular-nums">
          <div className={`rounded-xl border py-1.5 px-1 ${toneStyles.box}`}>
            <div className="text-sm sm:text-base font-black font-mono leading-tight">{dd}</div>
            <div className="text-[10px] font-bold opacity-80">ദിവസം</div>
          </div>
          <div className={`rounded-xl border py-1.5 px-1 ${toneStyles.box}`}>
            <div className="text-sm sm:text-base font-black font-mono leading-tight">{hh}</div>
            <div className="text-[10px] font-bold opacity-80">മണിക്കൂർ</div>
          </div>
          <div className={`rounded-xl border py-1.5 px-1 ${toneStyles.box}`}>
            <div className="text-sm sm:text-base font-black font-mono leading-tight">{mm}</div>
            <div className="text-[10px] font-bold opacity-80">മിനിറ്റ്</div>
          </div>
          <div className={`rounded-xl border py-1.5 px-1 ${toneStyles.box}`}>
            <div className="text-sm sm:text-base font-black font-mono leading-tight">{ss}</div>
            <div className="text-[10px] font-bold opacity-80">സെക്കൻഡ്</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold ${toneStyles.wrap} ${className}`}
    >
      <Clock className={`w-3.5 h-3.5 shrink-0 ${toneStyles.accent}`} />
      {label && <span>{label}:</span>}
      <span className={`font-mono font-black tracking-tight tabular-nums ${toneStyles.accent}`}>
        {parts.days > 0 ? `${parts.days}ദി ` : ""}
        {hh}:{mm}:{ss}
      </span>
      {showFormattedTarget && effectiveTarget && (
        <span className="text-[10px] opacity-75 font-mono tabular-nums">
          ({formatDeadlineDisplayMl(effectiveTarget)})
        </span>
      )}
    </div>
  );
}

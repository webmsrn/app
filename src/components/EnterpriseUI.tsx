import React from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, AlertCircle, Info, X } from "lucide-react";

export interface EnterprisePageHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  meta?: React.ReactNode;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * Clean Enterprise Light page header replacing heavy dark gradient banners.
 * Maximizes mobile viewport while preserving crisp hierarchy and 44px touch actions.
 */
export function EnterprisePageHeader({
  eyebrow,
  title,
  subtitle,
  meta,
  icon,
  actions,
  children,
}: EnterprisePageHeaderProps) {
  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="flex items-start gap-3 min-w-0">
          {icon && (
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/70 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
              {icon}
            </div>
          )}
          <div className="space-y-1 min-w-0">
            {eyebrow && (
              <p className="text-xs font-semibold text-emerald-700 tracking-normal">
                {eyebrow}
              </p>
            )}
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight leading-snug">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
                {subtitle}
              </p>
            )}
            {meta && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums pt-0.5">
                {meta}
              </div>
            )}
          </div>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {actions}
          </div>
        )}
      </div>

      {children}
    </section>
  );
}

export interface EnterpriseStepFooterProps {
  title: string;
  subtitle: string;
  backLabel?: string;
  onBack?: () => void;
  nextLabel: string;
  onNext: () => void;
  nextIcon?: React.ReactNode;
}

/**
 * Clean Enterprise Light step completion bar replacing dark gradient footer slabs.
 */
export function EnterpriseStepFooter({
  title,
  subtitle,
  backLabel,
  onBack,
  nextLabel,
  onNext,
  nextIcon,
}: EnterpriseStepFooterProps) {
  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/70 text-emerald-700 flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h3 className="font-bold text-sm text-slate-900 leading-snug">{title}</h3>
          <p className="text-xs text-slate-600 mt-0.5 tabular-nums leading-relaxed">
            {subtitle}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0 w-full sm:w-auto">
        {backLabel && onBack && (
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-300 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{backLabel}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onNext}
          className="flex-1 sm:flex-initial min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap"
        >
          {nextIcon}
          <span>{nextLabel}</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>
    </section>
  );
}

export interface EnterpriseEmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EnterpriseEmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EnterpriseEmptyStateProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center flex flex-col items-center justify-center space-y-3">
      <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
        {icon}
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="text-sm sm:text-base font-bold text-slate-900">{title}</h3>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{description}</p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs sm:text-sm font-bold transition cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export interface EnterpriseToastProps {
  message: string;
  type?: "success" | "error" | "info" | "warning";
  onDismiss?: () => void;
}

export function EnterpriseToast({
  message,
  type = "success",
  onDismiss,
}: EnterpriseToastProps) {
  const styles =
    type === "error"
      ? "bg-red-50 border-red-200 text-red-900"
      : type === "warning"
      ? "bg-amber-50 border-amber-200 text-amber-900"
      : type === "info"
      ? "bg-slate-50 border-slate-200 text-slate-900"
      : "bg-emerald-50 border-emerald-200 text-emerald-900";

  const Icon =
    type === "error" || type === "warning"
      ? AlertCircle
      : type === "info"
      ? Info
      : CheckCircle2;

  const iconColor =
    type === "error"
      ? "text-red-600"
      : type === "warning"
      ? "text-amber-600"
      : type === "info"
      ? "text-slate-600"
      : "text-emerald-600";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`px-4 py-3 rounded-xl border flex items-center justify-between gap-3 text-xs sm:text-sm font-medium ${styles}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
        <span className="leading-snug">{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="അടയ്ക്കുക"
          className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center hover:bg-black/5 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

import React from "react";
import { Calendar, Clock, X } from "lucide-react";
import { joinDateAndTime, splitDateAndTime } from "../utils/deadlineTime";

interface DateTimeDeadlineInputProps {
  value?: string;
  onChange: (nextVal: string) => void;
  defaultTime?: string;
  isDark?: boolean;
  label?: string;
  disabled?: boolean;
  allowClear?: boolean;
  className?: string;
}

export default function DateTimeDeadlineInput({
  value,
  onChange,
  defaultTime = "23:59",
  isDark = false,
  label,
  disabled = false,
  allowClear = false,
  className = "",
}: DateTimeDeadlineInputProps) {
  const { datePart, timePart } = splitDateAndTime(value, defaultTime);
  const effectiveTime = datePart ? timePart || defaultTime : defaultTime;

  const baseInputCls = isDark
    ? "bg-slate-950 border-slate-800 text-white focus:border-teal-500"
    : "bg-slate-50 border-slate-200 text-slate-900 focus:border-teal-600 focus:bg-white";

  return (
    <div className={`space-y-1 ${className}`}>
      {label && (
        <label className={`block text-xs font-bold ${isDark ? "text-slate-300" : "text-slate-700"}`}>
          {label}
        </label>
      )}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
        <div className="relative flex-1 min-w-[140px]">
          <Calendar className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="date"
            disabled={disabled}
            value={datePart}
            onChange={(e) => {
              const nextDate = e.target.value;
              if (!nextDate) {
                onChange("");
                return;
              }
              onChange(joinDateAndTime(nextDate, timePart || defaultTime, defaultTime));
            }}
            className={`w-full min-h-[44px] pl-8 pr-2.5 rounded-xl border text-xs font-mono font-bold outline-none tabular-nums disabled:opacity-50 ${baseInputCls}`}
          />
        </div>

        <div className="relative w-full sm:w-36 shrink-0">
          <Clock className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="time"
            disabled={disabled || !datePart}
            value={effectiveTime}
            onChange={(e) => {
              const nextTime = e.target.value || defaultTime;
              if (!datePart) return;
              onChange(joinDateAndTime(datePart, nextTime, defaultTime));
            }}
            className={`w-full min-h-[44px] pl-8 pr-2.5 rounded-xl border text-xs font-mono font-bold outline-none tabular-nums disabled:opacity-50 ${baseInputCls}`}
            aria-label="സമയം തിരഞ്ഞെടുക്കുക"
          />
        </div>

        {allowClear && datePart && !disabled && (
          <button
            type="button"
            onClick={() => onChange("")}
            className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center cursor-pointer transition shrink-0 ${
              isDark
                ? "border-slate-800 bg-slate-900 text-slate-400 hover:text-rose-400"
                : "border-slate-200 bg-white text-slate-500 hover:text-rose-600"
            }`}
            title="സമയപരിധി ഒഴിവാക്കുക"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      {datePart && (
        <p className={`text-[10px] font-medium tabular-nums ${isDark ? "text-slate-400" : "text-slate-500"}`}>
          ഡിഫോൾട്ട് സമയം രാത്രി 11:59 · ആവശ്യമെങ്കിൽ സമയം മാറ്റാം
        </p>
      )}
    </div>
  );
}

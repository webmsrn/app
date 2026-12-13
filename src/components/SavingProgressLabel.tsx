import React from "react";
import { Loader2 } from "lucide-react";

interface SavingButtonContentProps {
  isSaving: boolean;
  savingLabel?: string;
  idleLabel: string;
  icon?: React.ReactNode;
  spinnerClassName?: string;
}

export function SavingButtonContent({
  isSaving,
  savingLabel = "സേവ് ചെയ്യുന്നു...",
  idleLabel,
  icon,
  spinnerClassName = "w-4 h-4",
}: SavingButtonContentProps) {
  return (
    <>
      {isSaving ? (
        <Loader2 className={`${spinnerClassName} animate-spin shrink-0`} />
      ) : (
        icon || null
      )}
      <span className="whitespace-nowrap">{isSaving ? savingLabel : idleLabel}</span>
      {isSaving && (
        <span className="saving-progress-track" aria-hidden="true">
          <span className="saving-progress-bar block" />
        </span>
      )}
    </>
  );
}

import confetti from "canvas-confetti";

export const sortClassNames = (classes: string[]): string[] => {
  return [...classes].sort((a, b) => {
    const numA = parseInt(a.replace(/\D/g, ""), 10) || 0;
    const numB = parseInt(b.replace(/\D/g, ""), 10) || 0;
    if (numA !== numB) return numA - numB;
    return a.localeCompare(b, undefined, { numeric: true });
  });
};

export const triggerCelebration = () => {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate([120, 80, 200, 80, 400]);
    } catch {}
  }

  try {
    confetti({
      particleCount: 75,
      angle: 60,
      spread: 70,
      origin: { x: 0.05, y: 0.65 },
      colors: ["#10b981", "#f59e0b", "#6366f1", "#ec4899", "#3b82f6", "#14b8a6"],
    });
    confetti({
      particleCount: 75,
      angle: 120,
      spread: 70,
      origin: { x: 0.95, y: 0.65 },
      colors: ["#10b981", "#f59e0b", "#6366f1", "#ec4899", "#3b82f6", "#14b8a6"],
    });
    setTimeout(() => {
      confetti({
        particleCount: 90,
        spread: 100,
        origin: { y: 0.45 },
        colors: ["#10b981", "#f59e0b", "#6366f1", "#ec4899", "#3b82f6", "#14b8a6"],
      });
    }, 200);
  } catch {}
};

let lastCelebrationTapTs = 0;

export const shouldSkipTapCelebration = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest("button, a, input, select, textarea, label, [role='button']")
  );
};

export const triggerCelebrationDebounced = () => {
  const now = Date.now();
  if (now - lastCelebrationTapTs < 280) return;
  lastCelebrationTapTs = now;
  triggerCelebration();
};

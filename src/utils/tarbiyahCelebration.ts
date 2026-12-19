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

export const triggerVictoryConfetti = (isPerfectScore: boolean) => {
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    try {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    } catch {}
  }

  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate(isPerfectScore ? [60, 40, 120, 40, 220] : [45, 35, 90]);
    } catch {}
  }

  const palette = isPerfectScore
    ? ["#fbbf24", "#f59e0b", "#10b981", "#34d399", "#fef08a", "#ffffff"]
    : ["#10b981", "#34d399", "#fbbf24", "#38bdf8", "#a7f3d0"];

  try {
    confetti({
      particleCount: isPerfectScore ? 85 : 50,
      angle: 60,
      spread: isPerfectScore ? 75 : 62,
      startVelocity: isPerfectScore ? 46 : 38,
      origin: { x: 0.08, y: 0.62 },
      colors: palette,
    });
    confetti({
      particleCount: isPerfectScore ? 85 : 50,
      angle: 120,
      spread: isPerfectScore ? 75 : 62,
      startVelocity: isPerfectScore ? 46 : 38,
      origin: { x: 0.92, y: 0.62 },
      colors: palette,
    });

    if (isPerfectScore) {
      setTimeout(() => {
        confetti({
          particleCount: 110,
          spread: 110,
          startVelocity: 42,
          origin: { x: 0.5, y: 0.35 },
          colors: palette,
        });
      }, 240);
      setTimeout(() => {
        confetti({
          particleCount: 65,
          spread: 85,
          origin: { x: 0.5, y: 0.28 },
          colors: ["#fbbf24", "#fef08a", "#10b981"],
        });
      }, 540);
    } else {
      setTimeout(() => {
        confetti({
          particleCount: 55,
          spread: 90,
          origin: { x: 0.5, y: 0.4 },
          colors: palette,
        });
      }, 220);
    }
  } catch {}
};

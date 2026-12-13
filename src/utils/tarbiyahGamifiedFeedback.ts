// Synthesized Web Audio chimes & gentle mobile haptic feedback for Gamified Tarbiyah terms

const MUTE_STORAGE_KEY = "tarbiyah_gamified_sfx_muted";

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const WinCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!WinCtx) return null;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new WinCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function isTarbiyahSfxMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setTarbiyahSfxMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
  } catch {
    // Ignore storage errors
  }
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
  wave: OscillatorType = "triangle"
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain), now + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/**
 * Play a pleasant synthesized chime directly in response to a user tap.
 * - delta > 0: bright rising coin/marimba chime
 * - delta <= 0: soft subtle wood tap (non-punitive)
 * - isMilestone: 3-note uplifting celebration sparkle
 */
export function playTarbiyahPointSound(
  delta: number,
  options?: { isMilestone?: boolean; forcePlay?: boolean }
) {
  if (!options?.forcePlay && isTarbiyahSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (options?.isMilestone) {
      // Uplifting major triad arpeggio (C5 - E5 - G5 - C6)
      scheduleTone(ctx, 523.25, 0, 0.14, 0.11, "triangle");
      scheduleTone(ctx, 659.25, 0.06, 0.15, 0.11, "triangle");
      scheduleTone(ctx, 783.99, 0.12, 0.18, 0.12, "triangle");
      scheduleTone(ctx, 1046.5, 0.18, 0.28, 0.12, "sine");
      return;
    }

    if (delta > 0) {
      // Scale pitch subtly with point value (capped so it stays musical)
      const semitoneBoost = Math.min(7, Math.max(0, Math.round(delta) - 1));
      const baseFreq = 587.33 * Math.pow(2, semitoneBoost / 12); // D5 upwards
      const harmonicFreq = baseFreq * 1.498; // Perfect fifth coin shimmer
      scheduleTone(ctx, baseFreq, 0, 0.12, 0.11, "triangle");
      scheduleTone(ctx, harmonicFreq, 0.05, 0.18, 0.1, "sine");
      return;
    }

    // Subtle soft neutral wood tap for 0pt / uncheck
    scheduleTone(ctx, 290, 0, 0.07, 0.05, "sine");
  } catch {
    // Audio playback safely ignored if blocked
  }
}

/**
 * Celebratory victory chord when submitting a Gamified Tarbiyah entry.
 */
export function playTarbiyahVictoryFanfare(forcePlay = false) {
  if (!forcePlay && isTarbiyahSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    // Warm celebratory progression: G4 -> C5 -> E5 -> G5 -> C6
    scheduleTone(ctx, 392.0, 0, 0.14, 0.09, "triangle");
    scheduleTone(ctx, 523.25, 0.07, 0.16, 0.11, "triangle");
    scheduleTone(ctx, 659.25, 0.14, 0.18, 0.11, "triangle");
    scheduleTone(ctx, 783.99, 0.21, 0.22, 0.12, "triangle");
    scheduleTone(ctx, 1046.5, 0.28, 0.42, 0.14, "sine");
  } catch {
    // Ignore errors
  }
}

/**
 * Gentle mobile haptic pulse (respects mute toggle and safe fallback for desktop/iOS).
 */
export function triggerTarbiyahHaptic(
  kind: "tap" | "collect" | "milestone" | "submit",
  force = false
) {
  if (!force && isTarbiyahSfxMuted()) return;
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    if (kind === "collect") {
      navigator.vibrate(14);
    } else if (kind === "milestone") {
      navigator.vibrate([15, 35, 25]);
    } else if (kind === "submit") {
      navigator.vibrate([18, 35, 18, 40, 32]);
    } else {
      navigator.vibrate(7);
    }
  } catch {
    // Ignore unsupported device errors
  }
}

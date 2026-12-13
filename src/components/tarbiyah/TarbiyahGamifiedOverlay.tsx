import React, { useEffect, useRef } from "react";
import { Award, Star, Volume2, VolumeX } from "lucide-react";
import { prefersReducedMotion } from "../../utils/tarbiyahGamifiedFeedback";

export interface TarbiyahFloatingParticle {
  id: number;
  x: number;
  y: number;
  delta: number;
  isMilestone?: boolean;
}

interface TarbiyahFloatingScoreHudProps {
  earnedPoints: number;
  maxPoints: number;
  completedQuestions: number;
  totalQuestions: number;
  sfxMuted: boolean;
  onToggleMute: () => void;
  hudBumpKey: number;
}

export const TarbiyahFloatingScoreHud: React.FC<TarbiyahFloatingScoreHudProps> = ({
  earnedPoints,
  maxPoints,
  completedQuestions,
  totalQuestions,
  sfxMuted,
  onToggleMute,
  hudBumpKey,
}) => {
  const pct = maxPoints > 0 ? Math.min(100, Math.round((earnedPoints / maxPoints) * 100)) : 0;
  const tierLabel =
    pct >= 95 && earnedPoints > 0
      ? "സൂപ്പർ ചാമ്പ്യൻ"
      : pct >= 75
        ? "മിന്നും പ്രകടനം"
        : pct >= 40
          ? "മികച്ച മുന്നേറ്റം"
          : "പോയിന്റുകൾ നേടാം";

  return (
    <div
      className="sticky top-2 z-30 rounded-2xl bg-slate-900/95 text-white border border-emerald-500/40 shadow-lg backdrop-blur-md overflow-hidden"
      role="region"
      aria-label="പോയിന്റ് സ്കോർ ബാർ"
    >
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center shrink-0 shadow-xs">
            <Award className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-amber-300 truncate">{tierLabel}</div>
            <div className="text-[11px] text-slate-300 font-semibold tabular-nums whitespace-nowrap">
              {completedQuestions}/{totalQuestions} ചോദ്യങ്ങൾ · {pct}%
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            key={hudBumpKey}
            className="animate-tarbiyah-hud-bump flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-600/90 border border-emerald-400/50 font-mono tabular-nums"
          >
            <Star className="w-3.5 h-3.5 text-amber-300 fill-amber-300 shrink-0" />
            <span className="text-sm sm:text-base font-black text-white">{earnedPoints}</span>
            <span className="text-[11px] font-bold text-emerald-100">/ {maxPoints}</span>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={sfxMuted ? "ശബ്ദവും വൈബ്രേഷനും ഓൺ ചെയ്യുക" : "ശബ്ദവും വൈബ്രേഷനും മ്യൂട്ട് ചെയ്യുക"}
            title={sfxMuted ? "ശബ്ദം ഓൺ ചെയ്യുക" : "മ്യൂട്ട് ചെയ്യുക"}
            className={`min-h-[40px] min-w-[40px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition whitespace-nowrap shrink-0 ${
              sfxMuted
                ? "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
                : "bg-amber-500/20 border-amber-400/50 text-amber-200 hover:bg-amber-500/30"
            }`}
          >
            {sfxMuted ? <VolumeX className="w-4 h-4 shrink-0" /> : <Volume2 className="w-4 h-4 shrink-0" />}
            <span className="hidden sm:inline">{sfxMuted ? "മ്യൂട്ട്" : "ശബ്ദം"}</span>
          </button>
        </div>
      </div>

      {/* Slim animated collection meter */}
      <div className="h-1.5 w-full bg-slate-800 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-400 transition-all duration-300 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

export const TarbiyahFlyingParticles: React.FC<{ particles: TarbiyahFloatingParticle[] }> = ({
  particles,
}) => {
  if (particles.length === 0) return null;
  return (
    <div
      className="fixed inset-0 pointer-events-none z-[60] overflow-hidden"
      aria-hidden="true"
    >
      {particles.map((pt) => (
        <div
          key={pt.id}
          style={{ left: `${pt.x}px`, top: `${pt.y}px` }}
          className="fixed -translate-x-1/2 -translate-y-1/2 animate-tarbiyah-float-point"
        >
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-mono text-xs sm:text-sm font-black shadow-md border tabular-nums whitespace-nowrap ${
              pt.isMilestone
                ? "bg-amber-400 text-slate-950 border-amber-200"
                : "bg-emerald-600 text-white border-emerald-300"
            }`}
          >
            <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
            <span>+{Number(pt.delta.toFixed(2))}</span>
          </span>
        </div>
      ))}
    </div>
  );
};

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  alpha: number;
}

const CONFETTI_COLORS = ["#10B981", "#F59E0B", "#FBBF24", "#34D399", "#38BDF8", "#FB7185"];

export const TarbiyahConfettiCanvas: React.FC<{ burstKey: number }> = ({ burstKey }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!burstKey || prefersReducedMotion()) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const originY = Math.min(height * 0.35, 220);
    const pieces: ConfettiPiece[] = Array.from({ length: 72 }, (_, idx) => {
      const spreadAngle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const speed = 4.5 + Math.random() * 8.5;
      return {
        x: width * (0.2 + 0.6 * ((idx % 5) / 4)) + (Math.random() - 0.5) * 40,
        y: originY + (Math.random() - 0.5) * 40,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed - 1.5,
        size: 6 + Math.random() * 6,
        color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        alpha: 1,
      };
    });

    let animId = 0;
    const startTs = performance.now();
    const maxDurationMs = 2200;

    const tick = (now: number) => {
      const elapsed = now - startTs;
      ctx.clearRect(0, 0, width, height);

      let aliveCount = 0;
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.26; // Gravity
        p.vx *= 0.992;
        p.rotation += p.vRot;
        if (elapsed > 1200) {
          p.alpha = Math.max(0, 1 - (elapsed - 1200) / (maxDurationMs - 1200));
        }
        if (p.alpha <= 0.01 || p.y > height + 30) continue;
        aliveCount++;
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.55);
        ctx.restore();
      }

      if (aliveCount > 0 && elapsed < maxDurationMs) {
        animId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    animId = requestAnimationFrame(tick);
    return () => {
      if (animId) cancelAnimationFrame(animId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [burstKey]);

  if (!burstKey) return null;

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none z-[60]"
      aria-hidden="true"
    />
  );
};

"use client";

import { useEffect, useRef } from "react";

/**
 * Full-viewport dynamic ambient atmosphere with smoothly transitioning
 * deep-cobalt, ocean-teal, and emerald-slate light ribbons, subtle tactile
 * grain, and a gentle pointer-following spotlight on desktop.
 */
export default function DynamicAmbientBackground() {
  const spotlightRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = spotlightRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let rafId = 0;
    let targetX = 50;
    let targetY = 22;

    const handleMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      targetX = (event.clientX / window.innerWidth) * 100;
      targetY = (event.clientY / window.innerHeight) * 100;
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          el.style.setProperty("--spot-x", `${targetX.toFixed(2)}%`);
          el.style.setProperty("--spot-y", `${targetY.toFixed(2)}%`);
        });
      }
    };

    window.addEventListener("pointermove", handleMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", handleMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#050811]"
    >
      {/* Slowly morphing atmospheric light layers */}
      <div className="ambient-aurora-layer ambient-aurora-1" />
      <div className="ambient-aurora-layer ambient-aurora-2" />
      <div className="ambient-aurora-layer ambient-aurora-3" />

      {/* Subtle drifting horizon light wave */}
      <div className="ambient-horizon-wave" />

      {/* Interactive pointer-reactive radial illumination */}
      <div ref={spotlightRef} className="ambient-spotlight" />

      {/* Fine tactile grain overlay for surface depth */}
      <div className="ambient-noise-overlay" />
    </div>
  );
}

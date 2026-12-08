import type { CSSProperties } from "react";

type AuroraProps = {
  colorStops?: [string, string, string];
  amplitude?: number;
  blend?: number;
  height?: number;
  speed?: number;
  glow?: number;
  className?: string;
};

/**
 * Lightweight CSS Aurora background. Uses layered radial gradients rather than
 * a WebGL canvas so it remains inexpensive on mobile and easy to pause for
 * users who prefer reduced motion.
 */
export default function Aurora({
  colorStops = ["#5227FF", "#7cff67", "#5227FF"],
  amplitude = 1,
  blend = 0.5,
  height = 0.45,
  speed = 1,
  glow = 0.6,
  className = "",
}: AuroraProps) {
  const safeSpeed = Math.max(0.2, Math.min(speed, 3));
  const safeHeight = Math.max(0.15, Math.min(height, 1));
  const safeAmplitude = Math.max(0, Math.min(amplitude, 2));
  const safeBlend = Math.max(0, Math.min(blend, 1));
  const safeGlow = Math.max(0, Math.min(glow, 1));

  const style = {
    "--aurora-one": colorStops[0],
    "--aurora-two": colorStops[1],
    "--aurora-three": colorStops[2],
    "--aurora-height": `${safeHeight * 100}%`,
    "--aurora-amplitude": safeAmplitude,
    "--aurora-opacity": safeBlend,
    "--aurora-blur": `${18 + safeGlow * 54}px`,
    "--aurora-duration": `${26 / safeSpeed}s`,
  } as CSSProperties;

  return (
    <div
      aria-hidden="true"
      className={`cs-aurora pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      style={style}
    >
      <div className="cs-aurora__layer cs-aurora__layer--one" />
      <div className="cs-aurora__layer cs-aurora__layer--two" />
      <div className="cs-aurora__layer cs-aurora__layer--three" />
      <div className="cs-aurora__veil" />
    </div>
  );
}

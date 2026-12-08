import { motion, useReducedMotion } from "motion/react";

type AmbientFieldProps = {
  variant?: "dark" | "light";
  className?: string;
};

/** Lightweight decorative atmosphere shared by the public hero and auth panel. */
export function AmbientField({ variant = "dark", className = "" }: AmbientFieldProps) {
  const reduceMotion = useReducedMotion();
  const dark = variant === "dark";
  return (
    <div aria-hidden="true" className={`pointer-events-none overflow-hidden ${className}`}>
      <svg className="absolute inset-0 h-full w-full opacity-40" viewBox="0 0 900 620" preserveAspectRatio="xMidYMid slice" fill="none">
        <defs>
          <linearGradient id={dark ? "ambient-line-dark" : "ambient-line-light"} x1="0" y1="0" x2="900" y2="620" gradientUnits="userSpaceOnUse">
            <stop stopColor={dark ? "#6ee7b7" : "#047857"} stopOpacity=".02" />
            <stop offset=".52" stopColor={dark ? "#6ee7b7" : "#047857"} stopOpacity=".34" />
            <stop offset="1" stopColor={dark ? "#a3e635" : "#65a30d"} stopOpacity=".03" />
          </linearGradient>
        </defs>
        <path d="M-30 470C150 360 205 520 365 390S635 150 930 240" stroke={`url(#${dark ? "ambient-line-dark" : "ambient-line-light"})`} strokeWidth="1.2" />
        <path d="M-50 540C150 430 260 590 420 450S670 230 950 315" stroke={`url(#${dark ? "ambient-line-dark" : "ambient-line-light"})`} strokeWidth=".8" strokeDasharray="4 9" />
        <circle cx="690" cy="170" r="110" stroke={dark ? "#a7f3d0" : "#047857"} strokeOpacity=".12" />
        <circle cx="690" cy="170" r="76" stroke={dark ? "#a7f3d0" : "#047857"} strokeOpacity=".1" strokeDasharray="3 8" />
      </svg>
      <motion.div
        className={`absolute -right-24 top-8 h-72 w-72 rounded-full blur-[90px] ${dark ? "bg-emerald-400/20" : "bg-emerald-300/30"}`}
        animate={reduceMotion ? undefined : { x: [0, -22, 0], y: [0, 18, 0], opacity: [0.45, 0.7, 0.45] }}
        transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className={`absolute -bottom-28 left-[18%] h-64 w-64 rounded-full blur-[90px] ${dark ? "bg-lime-300/10" : "bg-lime-300/20"}`}
        animate={reduceMotion ? undefined : { x: [0, 24, 0], y: [0, -16, 0], opacity: [0.3, 0.55, 0.3] }}
        transition={{ duration: 17, repeat: Infinity, ease: "easeInOut", delay: 1.5 }}
      />
      <div className={`absolute inset-0 ${dark ? "bg-[radial-gradient(ellipse_at_72%_22%,rgba(110,231,183,.08),transparent_38%)]" : "bg-[radial-gradient(ellipse_at_72%_22%,rgba(16,185,129,.06),transparent_38%)]"}`} />
    </div>
  );
}

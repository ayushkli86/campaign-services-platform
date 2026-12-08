import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

type FloatingStatusCardProps = {
  className?: string;
  icon: ReactNode;
  eyebrow: string;
  title: string;
  detail: string;
  dark?: boolean;
};

/** Reusable compact status surface for decorative campaign / portal previews. */
export function FloatingStatusCard({ className = "", icon, eyebrow, title, detail, dark = false }: FloatingStatusCardProps) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      aria-hidden="true"
      className={`pointer-events-none absolute z-20 hidden max-w-[220px] rounded-2xl border p-3.5 shadow-[0_18px_50px_rgba(0,0,0,.18)] backdrop-blur-xl sm:block ${dark ? "border-white/15 bg-[#0b3028]/85 text-white" : "border-emerald-900/10 bg-white/95 text-[#173b30]"} ${className}`}
      animate={reduceMotion ? undefined : { y: [0, -7, 0] }}
      transition={{ duration: 6.8, repeat: Infinity, ease: "easeInOut" }}
    >
      <div className="flex items-center gap-2.5">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${dark ? "bg-emerald-300/15 text-emerald-200" : "bg-emerald-50 text-emerald-700"}`}>{icon}</span>
        <span className="min-w-0">
          <span className={`block text-[9px] font-bold uppercase tracking-[.14em] ${dark ? "text-emerald-200/65" : "text-emerald-700/65"}`}>{eyebrow}</span>
          <span className="mt-0.5 block text-xs font-extrabold">{title}</span>
        </span>
      </div>
      <p className={`mt-2 text-[10px] leading-4 ${dark ? "text-emerald-50/65" : "text-[#63756d]"}`}>{detail}</p>
    </motion.div>
  );
}
